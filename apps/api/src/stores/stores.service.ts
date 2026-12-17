import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { distanceKm, isOpenAt, validateShifts, type Shift } from '@night-food/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { normalizeVnPhone } from '../common/phone';
import { slugify } from '../common/slug';
import { InjectDb, type Database } from '../db/database.module';
import { categories, menuItems, storeHours, stores, users, type Store } from '../db/schema';
import type { CreateStoreDto, ShiftDto, UpdateStoreDto } from './dto/store.dto';

type StoreStatus = Store['status'];

export type StoreWithHours = Store & { hours: Shift[]; isOpenNow: boolean };

const toShift = (h: { dayOfWeek: number; openMinute: number; closeMinute: number }): Shift => ({
  dayOfWeek: h.dayOfWeek,
  openMinute: h.openMinute,
  closeMinute: h.closeMinute,
});

@Injectable()
export class StoresService {
  constructor(@InjectDb() private readonly db: Database) {}

  // ---------- Dùng chung ----------

  private withOpenState<T extends Store & { hours: Shift[] }>(store: T, now = new Date()) {
    return {
      ...store,
      hours: store.hours.map(toShift),
      isOpenNow:
        store.status === 'approved' && store.isAcceptingOrders && isOpenAt(store.hours, now),
    };
  }

  /** Tạo slug không trùng: chao-long-co-lan, chao-long-co-lan-2, ... */
  private async uniqueSlug(name: string, excludeId?: string): Promise<string> {
    const base = slugify(name) || 'quan';
    const taken = new Set(
      (
        await this.db
          .select({ slug: stores.slug, id: stores.id })
          .from(stores)
          .where(
            inArray(
              stores.slug,
              Array.from({ length: 20 }, (_, i) => (i === 0 ? base : `${base}-${i + 1}`)),
            ),
          )
      )
        .filter((r) => r.id !== excludeId)
        .map((r) => r.slug),
    );
    for (let i = 1; i <= 20; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!taken.has(slug)) return slug;
    }
    return `${base}-${Date.now().toString(36)}`;
  }

  private cleanPhone(phone: string): string {
    const p = normalizeVnPhone(phone);
    if (!p) throw new BadRequestException('Số điện thoại quán không hợp lệ');
    return p;
  }

  // ---------- Chủ quán ----------

  async findByOwner(ownerId: string): Promise<StoreWithHours | null> {
    const store = await this.db.query.stores.findFirst({
      where: eq(stores.ownerId, ownerId),
      with: { hours: { orderBy: [asc(storeHours.dayOfWeek), asc(storeHours.openMinute)] } },
    });
    return store ? this.withOpenState(store) : null;
  }

  /** Lấy quán của chủ quán, báo lỗi nếu chưa tạo */
  async requireOwnStore(ownerId: string): Promise<Store> {
    const store = await this.db.query.stores.findFirst({ where: eq(stores.ownerId, ownerId) });
    if (!store) throw new NotFoundException('Bạn chưa tạo quán');
    return store;
  }

  async create(ownerId: string, dto: CreateStoreDto): Promise<StoreWithHours> {
    if (await this.db.query.stores.findFirst({ where: eq(stores.ownerId, ownerId) })) {
      throw new ConflictException('Mỗi tài khoản chỉ quản lý một quán');
    }
    await this.db.insert(stores).values({
      ...dto,
      phone: this.cleanPhone(dto.phone),
      ownerId,
      slug: await this.uniqueSlug(dto.name),
      status: 'pending',
    });
    return (await this.findByOwner(ownerId))!;
  }

  async update(ownerId: string, dto: UpdateStoreDto): Promise<StoreWithHours> {
    const store = await this.requireOwnStore(ownerId);
    const patch: Partial<typeof stores.$inferInsert> = { ...dto };
    if (dto.phone !== undefined) patch.phone = this.cleanPhone(dto.phone);
    if (dto.name !== undefined && dto.name !== store.name) {
      patch.slug = await this.uniqueSlug(dto.name, store.id);
    }
    await this.db.update(stores).set(patch).where(eq(stores.id, store.id));
    return (await this.findByOwner(ownerId))!;
  }

  async setAccepting(ownerId: string, isAcceptingOrders: boolean): Promise<StoreWithHours> {
    const store = await this.requireOwnStore(ownerId);
    await this.db.update(stores).set({ isAcceptingOrders }).where(eq(stores.id, store.id));
    return (await this.findByOwner(ownerId))!;
  }

  /** Thay toàn bộ lịch mở cửa */
  async setHours(ownerId: string, shifts: ShiftDto[]): Promise<StoreWithHours> {
    const store = await this.requireOwnStore(ownerId);
    const error = validateShifts(shifts);
    if (error) throw new BadRequestException(error);

    await this.db.transaction(async (tx) => {
      await tx.delete(storeHours).where(eq(storeHours.storeId, store.id));
      if (shifts.length) {
        await tx
          .insert(storeHours)
          .values(shifts.map((s) => ({ ...toShift(s), storeId: store.id })));
      }
    });
    return (await this.findByOwner(ownerId))!;
  }

  // ---------- Admin ----------

  async listForAdmin(status?: StoreStatus) {
    const rows = await this.db
      .select({
        id: stores.id,
        name: stores.name,
        slug: stores.slug,
        address: stores.address,
        phone: stores.phone,
        status: stores.status,
        createdAt: stores.createdAt,
        ownerName: users.name,
        ownerPhone: users.phone,
      })
      .from(stores)
      .innerJoin(users, eq(users.id, stores.ownerId))
      .where(status ? eq(stores.status, status) : undefined)
      .orderBy(asc(stores.createdAt));

    if (!rows.length) return [];
    // Đếm số món để admin biết quán đã có menu chưa
    const counts = await this.db
      .select({ storeId: menuItems.storeId, id: menuItems.id })
      .from(menuItems)
      .where(
        inArray(
          menuItems.storeId,
          rows.map((r) => r.id),
        ),
      );
    const countBy = new Map<string, number>();
    for (const c of counts) countBy.set(c.storeId, (countBy.get(c.storeId) ?? 0) + 1);
    return rows.map((r) => ({ ...r, menuItemCount: countBy.get(r.id) ?? 0 }));
  }

  async setStatus(storeId: string, status: StoreStatus) {
    const [updated] = await this.db
      .update(stores)
      .set({ status })
      .where(eq(stores.id, storeId))
      .returning({ id: stores.id, status: stores.status });
    if (!updated) throw new NotFoundException('Không tìm thấy quán');
    return updated;
  }

  // ---------- Công khai ----------

  /**
   * Danh sách quán đã duyệt: quán đang mở lên trước, rồi gần trước (nếu có vị trí khách).
   * Số quán còn ít nên tính khoảng cách trong code; khi nhiều quán sẽ chuyển sang PostGIS.
   */
  async listPublic(near?: { lat: number; lng: number }, now = new Date()) {
    const rows = await this.db.query.stores.findMany({
      where: eq(stores.status, 'approved'),
      with: { hours: true },
      orderBy: [asc(stores.name)],
    });
    return rows
      .map((s) => {
        const pub = this.toPublic(this.withOpenState(s, now));
        const d = near ? distanceKm(near, s) : null;
        return { ...pub, distanceKm: d === null ? null : Math.round(d * 100) / 100 };
      })
      .sort(
        (a, b) =>
          Number(b.isOpenNow) - Number(a.isOpenNow) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
      );
  }

  async findPublicBySlug(slug: string) {
    const store = await this.db.query.stores.findFirst({
      where: and(eq(stores.slug, slug), eq(stores.status, 'approved')),
      with: {
        hours: { orderBy: [asc(storeHours.dayOfWeek), asc(storeHours.openMinute)] },
        categories: { orderBy: [asc(categories.sortOrder), asc(categories.name)] },
        menuItems: {
          orderBy: [asc(menuItems.sortOrder), asc(menuItems.name)],
          with: {
            optionGroups: {
              orderBy: (g, { asc }) => [asc(g.sortOrder)],
              with: { options: { orderBy: (o, { asc }) => [asc(o.sortOrder)] } },
            },
          },
        },
      },
    });
    if (!store) throw new NotFoundException('Không tìm thấy quán');
    const { categories: cats, menuItems: items, ...rest } = store;
    return { ...this.toPublic(this.withOpenState(rest)), categories: cats, menuItems: items };
  }

  private toPublic(s: StoreWithHours) {
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      phone: s.phone,
      coverImageUrl: s.coverImageUrl,
      fulfillment: s.fulfillment,
      deliveryRadiusKm: s.deliveryRadiusKm,
      deliveryFee: s.deliveryFee,
      minOrder: s.minOrder,
      isAcceptingOrders: s.isAcceptingOrders,
      hours: s.hours,
      isOpenNow: s.isOpenNow,
    };
  }
}
