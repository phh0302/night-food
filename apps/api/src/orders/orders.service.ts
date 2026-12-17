import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { canTransition, type UserRole } from '@night-food/shared';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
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
import type { CreateOrderDto, QuoteOrderDto } from './dto/order.dto';
import { buildQuote, type Quote } from './pricing';

/** Mỗi khách tối đa bấy nhiêu đơn đang chờ quán xác nhận, chống spam */
const MAX_PENDING_PER_CUSTOMER = 3;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I, O, 0, 1 cho dễ đọc qua điện thoại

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

@Injectable()
export class OrdersService {
  constructor(@InjectDb() private readonly db: Database) {}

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
        return this.findForUser(id, { id: customerId, role: 'customer' });
      } catch (err) {
        // Trùng mã đơn (rất hiếm) → thử mã khác
        if ((err as { cause?: { code?: string } }).cause?.code === '23505') continue;
        throw err;
      }
    }
    throw new ConflictException('Không tạo được mã đơn, vui lòng thử lại');
  }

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
    const order = await this.db.query.orders.findFirst({
      where: eq(orders.id, id),
      with: {
        store: {
          columns: { id: true, name: true, slug: true, phone: true, address: true, ownerId: true },
        },
        items: true,
        statusLogs: { orderBy: [asc(orderStatusLogs.createdAt)] },
      },
    });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    const allowed =
      user.role === 'admin' ||
      (user.role === 'customer' && order.customerId === user.id) ||
      (user.role === 'merchant' && order.store.ownerId === user.id);
    // Trả 404 thay vì 403 để không lộ "đơn này có tồn tại"
    if (!allowed) throw new NotFoundException('Không tìm thấy đơn hàng');

    const { ownerId: _owner, ...store } = order.store;
    return { ...order, store };
  }

  async cancelByCustomer(id: string, customerId: string, reason?: string) {
    const order = await this.findForUser(id, { id: customerId, role: 'customer' });
    if (!canTransition(order.status, 'CANCELLED', 'customer', order.fulfillment)) {
      throw new ForbiddenException('Quán đã nhận đơn, không huỷ được nữa. Hãy gọi cho quán.');
    }

    const updated = await this.db.transaction(async (tx) => {
      // Điều kiện status = PENDING trong câu UPDATE: tránh trường hợp quán vừa nhận đơn cùng lúc
      const [row] = await tx
        .update(orders)
        .set({ status: 'CANCELLED', cancelReason: reason || 'Khách huỷ đơn' })
        .where(and(eq(orders.id, id), eq(orders.status, 'PENDING')))
        .returning({ id: orders.id });
      if (!row) return false;
      await tx.insert(orderStatusLogs).values({
        orderId: id,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        changedBy: customerId,
      });
      return true;
    });
    if (!updated) {
      throw new ConflictException('Quán vừa cập nhật đơn này, vui lòng tải lại trang');
    }
    return this.findForUser(id, { id: customerId, role: 'customer' });
  }
}
