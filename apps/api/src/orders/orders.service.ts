import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  canTransition,
  formatVnd,
  ORDER_STATUS_LABEL_VI,
  type OrderStatus,
  type StatusActor,
  type UserRole,
} from '@night-food/shared';
import type { Queue } from 'bullmq';
import { and, asc, count, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { normalizeVnPhone } from '../common/phone';
import { InjectDb, type Database } from '../db/database.module';
import {
  menuItems,
  optionGroups,
  options,
  orderItems,
  orders,
  orderStatusLogs,
  storeHours,
  stores,
} from '../db/schema';
import { PushService } from '../push/push.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { CreateOrderDto, QuoteOrderDto } from './dto/order.dto';
import { acceptTimeoutMs, ORDER_EXPIRY_QUEUE } from './order-expiry.queue';
import { buildQuote, type Quote } from './pricing';

/** Mỗi khách tối đa bấy nhiêu đơn đang chờ quán xác nhận, chống spam */
const MAX_PENDING_PER_CUSTOMER = 3;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I, O, 0, 1 cho dễ đọc qua điện thoại

const ACTIVE_STATUSES: OrderStatus[] = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'DELIVERING'];

/** Thông báo đẩy cho khách khi đơn đổi trạng thái */
const CUSTOMER_PUSH: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: 'Quán đã nhận đơn của bạn 👍',
  PREPARING: 'Quán đang chuẩn bị món',
  READY: 'Món đã xong, mời bạn đến lấy 🏃',
  DELIVERING: 'Đơn đang được giao tới bạn 🛵',
  COMPLETED: 'Đơn đã hoàn thành. Chúc ngon miệng!',
  REJECTED: 'Rất tiếc, quán đã từ chối đơn',
  EXPIRED: 'Quán không phản hồi kịp nên đơn đã tự huỷ',
};

function newOrderCode(now = new Date()): string {
  const d = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replace(/-/g, '');
  const rand = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  return `NF${d}-${rand}`; // vd NF261217-K7QX
}

export interface Actor {
  /** null = hệ thống (job tự huỷ) */
  id: string | null;
  role: StatusActor;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectDb() private readonly db: Database,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
    @Inject(ORDER_EXPIRY_QUEUE) private readonly expiryQueue: Queue,
  ) {}

  // ---------- Đặt đơn ----------

  /** Tính giá + kiểm tra mọi điều kiện, không ghi gì vào DB */
  async quote(dto: QuoteOrderDto): Promise<Quote> {
    const store = await this.db.query.stores.findFirst({
      where: eq(stores.id, dto.storeId),
      with: { hours: { orderBy: [asc(storeHours.dayOfWeek)] } },
    });
    if (!store || store.status === 'pending') throw new NotFoundException('Không tìm thấy quán');

    const ids = [...new Set(dto.items.map((i) => i.menuItemId))];
    const found = await this.db.query.menuItems.findMany({
      where: and(eq(menuItems.storeId, store.id), inArray(menuItems.id, ids)),
      with: {
        optionGroups: {
          orderBy: [asc(optionGroups.sortOrder)],
          with: { options: { orderBy: [asc(options.sortOrder)] } },
        },
      },
    });
    return buildQuote(store, found, dto);
  }

  async create(customerId: string, dto: CreateOrderDto) {
    const phone = normalizeVnPhone(dto.customerPhone);
    if (!phone) throw new BadRequestException('Số điện thoại người nhận không hợp lệ');
    if (dto.fulfillment === 'delivery' && !dto.deliveryAddress?.trim()) {
      throw new BadRequestException('Vui lòng nhập địa chỉ giao hàng');
    }

    const q = await this.quote(dto);
    if (q.problems.length) throw new BadRequestException(q.problems[0]);

    const [{ pending }] = await this.db
      .select({ pending: count() })
      .from(orders)
      .where(and(eq(orders.customerId, customerId), eq(orders.status, 'PENDING')));
    if (pending >= MAX_PENDING_PER_CUSTOMER) {
      throw new ConflictException(
        `Bạn đang có ${pending} đơn chờ quán xác nhận. Vui lòng đợi trước khi đặt thêm.`,
      );
    }

    const isDelivery = dto.fulfillment === 'delivery';
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const id = await this.db.transaction(async (tx) => {
          const [order] = await tx
            .insert(orders)
            .values({
              code: newOrderCode(),
              customerId,
              storeId: dto.storeId,
              fulfillment: dto.fulfillment,
              deliveryAddress: isDelivery ? dto.deliveryAddress!.trim() : null,
              lat: isDelivery ? dto.lat : null,
              lng: isDelivery ? dto.lng : null,
              customerName: dto.customerName,
              customerPhone: phone,
              note: dto.note || null,
              subtotal: q.subtotal,
              deliveryFee: q.deliveryFee,
              total: q.total,
              paymentMethod: 'cod',
            })
            .returning({ id: orders.id });
          await tx.insert(orderItems).values(
            q.lines.map((l) => ({
              orderId: order.id,
              menuItemId: l.menuItemId,
              nameSnapshot: l.name,
              priceSnapshot: l.unitPrice,
              quantity: l.quantity,
              optionsSnapshot: l.options,
              lineTotal: l.lineTotal,
            })),
          );
          await tx.insert(orderStatusLogs).values({
            orderId: order.id,
            fromStatus: null,
            toStatus: 'PENDING',
            changedBy: customerId,
          });
          return order.id;
        });

        this.scheduleExpiry(id);
        void this.notifyNewOrder(id);
        return this.findForUser(id, { id: customerId, role: 'customer' });
      } catch (err) {
        // Trùng mã đơn (rất hiếm) → thử mã khác
        if ((err as { cause?: { code?: string } }).cause?.code === '23505') continue;
        throw err;
      }
    }
    throw new ConflictException('Không tạo được mã đơn, vui lòng thử lại');
  }

  // ---------- Xem đơn ----------

  async listForCustomer(customerId: string) {
    const rows = await this.db.query.orders.findMany({
      where: eq(orders.customerId, customerId),
      orderBy: [desc(orders.createdAt)],
      limit: 50,
      columns: {
        id: true,
        code: true,
        status: true,
        fulfillment: true,
        total: true,
        createdAt: true,
      },
      with: {
        store: { columns: { name: true, slug: true } },
        items: { columns: { nameSnapshot: true, quantity: true } },
      },
    });
    return rows.map(({ items, ...o }) => ({
      ...o,
      itemCount: items.reduce((s, i) => s + i.quantity, 0),
      summary: items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', '),
    }));
  }

  /** Khách xem đơn của mình, chủ quán xem đơn của quán mình, admin xem tất cả */
  async findForUser(id: string, user: { id: string; role: UserRole }) {
    const order = await this.loadOrder(id);
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    const allowed =
      user.role === 'admin' ||
      (user.role === 'customer' && order.customerId === user.id) ||
      (user.role === 'merchant' && order.store.ownerId === user.id);
    // Trả 404 thay vì 403 để không lộ "đơn này có tồn tại"
    if (!allowed) throw new NotFoundException('Không tìm thấy đơn hàng');
    return this.toView(order);
  }

  /** Đơn của quán: active = đang xử lý, history = 50 đơn đã kết thúc gần nhất */
  async listForMerchant(ownerId: string, scope: 'active' | 'history') {
    const store = await this.db.query.stores.findFirst({
      where: eq(stores.ownerId, ownerId),
      columns: { id: true },
    });
    if (!store) throw new NotFoundException('Bạn chưa tạo quán');

    const rows = await this.db.query.orders.findMany({
      where: and(
        eq(orders.storeId, store.id),
        scope === 'active'
          ? inArray(orders.status, ACTIVE_STATUSES)
          : notInArray(orders.status, ACTIVE_STATUSES),
      ),
      orderBy: [scope === 'active' ? asc(orders.createdAt) : desc(orders.createdAt)],
      limit: scope === 'active' ? 200 : 50,
      with: { items: true },
    });
    return rows.map((o) => this.toMerchantView(o));
  }

  /** Một đơn ở dạng hiển thị cho màn hình của quán */
  async merchantViewById(id: string) {
    const o = await this.loadOrder(id);
    if (!o) throw new NotFoundException('Không tìm thấy đơn hàng');
    return this.toMerchantView(o);
  }

  // ---------- Đổi trạng thái ----------

  /**
   * Đổi trạng thái đơn, dùng chung cho quán, khách và hệ thống.
   * Câu UPDATE có điều kiện "status = trạng thái cũ" nên 2 người bấm cùng lúc thì chỉ 1 người thành công.
   */
  async transition(id: string, to: OrderStatus, actor: Actor, reason?: string) {
    const order = await this.loadOrder(id);
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    const owns =
      actor.role === 'system' ||
      actor.role === 'admin' ||
      (actor.role === 'merchant' && order.store.ownerId === actor.id) ||
      (actor.role === 'customer' && order.customerId === actor.id);
    if (!owns) throw new NotFoundException('Không tìm thấy đơn hàng');

    const from = order.status;
    if (!canTransition(from, to, actor.role, order.fulfillment)) {
      if (actor.role === 'customer' && to === 'CANCELLED') {
        throw new ForbiddenException('Quán đã nhận đơn, không huỷ được nữa. Hãy gọi cho quán.');
      }
      throw new BadRequestException(
        `Không thể chuyển đơn từ "${ORDER_STATUS_LABEL_VI[from]}" sang "${ORDER_STATUS_LABEL_VI[to]}"`,
      );
    }

    const now = new Date();
    const patch: Partial<typeof orders.$inferInsert> = { status: to };
    if (to === 'ACCEPTED') patch.acceptedAt = now;
    if (to === 'COMPLETED') {
      patch.completedAt = now;
      patch.paymentStatus = 'paid'; // COD: hoàn thành nghĩa là đã thu tiền
    }
    if (to === 'CANCELLED') patch.cancelReason = reason || 'Khách huỷ đơn';
    if (to === 'REJECTED') patch.cancelReason = reason || 'Quán không nhận đơn';
    if (to === 'EXPIRED') patch.cancelReason = 'Quán không phản hồi kịp thời';

    const ok = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set(patch)
        .where(and(eq(orders.id, id), eq(orders.status, from)))
        .returning({ id: orders.id });
      if (!row) return false;
      await tx.insert(orderStatusLogs).values({
        orderId: id,
        fromStatus: from,
        toStatus: to,
        changedBy: actor.id,
      });
      return true;
    });
    if (!ok) throw new ConflictException('Đơn vừa được cập nhật ở nơi khác, vui lòng tải lại');

    if (from === 'PENDING') this.cancelExpiry(id);

    const updated = (await this.loadOrder(id))!;
    this.realtime.orderUpdated(updated.storeId, updated.customerId, this.toMerchantView(updated));
    if (actor.role !== 'customer' && CUSTOMER_PUSH[to]) {
      void this.push.sendToUser(updated.customerId, {
        title: `${updated.store.name} · ${updated.code}`,
        body:
          to === 'REJECTED' && updated.cancelReason
            ? `${CUSTOMER_PUSH[to]}: ${updated.cancelReason}`
            : CUSTOMER_PUSH[to]!,
        url: `/orders/${id}`,
        tag: `order-${id}`,
      });
    }
    return this.toView(updated);
  }

  cancelByCustomer(id: string, customerId: string, reason?: string) {
    return this.transition(id, 'CANCELLED', { id: customerId, role: 'customer' }, reason);
  }

  /** Gọi bởi job hết hạn: chỉ đổi khi đơn vẫn còn PENDING, mọi trường hợp khác bỏ qua êm */
  async expireIfPending(id: string): Promise<boolean> {
    const order = await this.db.query.orders.findFirst({
      where: eq(orders.id, id),
      columns: { status: true },
    });
    if (order?.status !== 'PENDING') return false;
    try {
      await this.transition(id, 'EXPIRED', { id: null, role: 'system' });
      this.logger.log(`Đơn ${id} tự huỷ vì quán không phản hồi`);
      return true;
    } catch (err) {
      if (err instanceof ConflictException) return false; // quán vừa nhận đơn đúng lúc
      throw err;
    }
  }

  // ---------- Nội bộ ----------

  private loadOrder(id: string) {
    return this.db.query.orders.findFirst({
      where: eq(orders.id, id),
      with: {
        store: {
          columns: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            address: true,
            ownerId: true,
          },
        },
        items: true,
        statusLogs: { orderBy: [asc(orderStatusLogs.createdAt)] },
      },
    });
  }

  private expiresAt(o: { status: OrderStatus; createdAt: Date }) {
    return o.status === 'PENDING' ? new Date(o.createdAt.getTime() + acceptTimeoutMs()) : null;
  }

  /** Dữ liệu đầy đủ cho trang chi tiết đơn (bỏ ownerId của quán) */
  private toView(order: NonNullable<Awaited<ReturnType<OrdersService['loadOrder']>>>) {
    const { ownerId: _owner, ...store } = order.store;
    return { ...order, store, expiresAt: this.expiresAt(order) };
  }

  /** Dữ liệu cho màn hình đơn của quán */
  private toMerchantView(
    o: typeof orders.$inferSelect & { items: (typeof orderItems.$inferSelect)[] },
  ) {
    return {
      id: o.id,
      code: o.code,
      status: o.status,
      fulfillment: o.fulfillment,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      deliveryAddress: o.deliveryAddress,
      lat: o.lat,
      lng: o.lng,
      note: o.note,
      subtotal: o.subtotal,
      deliveryFee: o.deliveryFee,
      total: o.total,
      cancelReason: o.cancelReason,
      createdAt: o.createdAt,
      acceptedAt: o.acceptedAt,
      completedAt: o.completedAt,
      expiresAt: this.expiresAt(o),
      items: o.items.map((i) => ({
        id: i.id,
        name: i.nameSnapshot,
        quantity: i.quantity,
        options: i.optionsSnapshot.map((x) => x.option),
        lineTotal: i.lineTotal,
      })),
    };
  }

  private scheduleExpiry(orderId: string) {
    this.expiryQueue
      .add(
        'expire',
        { orderId },
        {
          jobId: `expire-${orderId}`,
          delay: acceptTimeoutMs(),
          removeOnComplete: true,
          removeOnFail: 100,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5_000 },
        },
      )
      .catch((err: Error) =>
        this.logger.warn(`Không đặt được hẹn giờ huỷ đơn (${err.message}); sẽ dùng quét định kỳ`),
      );
  }

  private cancelExpiry(orderId: string) {
    this.expiryQueue.remove(`expire-${orderId}`).catch(() => {});
  }

  private async notifyNewOrder(id: string) {
    try {
      const order = await this.loadOrder(id);
      if (!order) return;
      this.realtime.orderNew(order.storeId, this.toMerchantView(order));
      const qty = order.items.reduce((s, i) => s + i.quantity, 0);
      await this.push.sendToUser(order.store.ownerId, {
        title: `🔔 Đơn mới ${order.code}`,
        body: `${qty} món · ${formatVnd(order.total)} · ${
          order.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Tự đến lấy'
        }`,
        url: '/merchant/orders',
        tag: `order-${id}`,
      });
    } catch (err) {
      this.logger.error(`Báo đơn mới thất bại: ${(err as Error).message}`);
    }
  }
}
