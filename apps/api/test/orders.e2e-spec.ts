/**
 * Test luồng đặt đơn với database thật.
 * Cần Postgres đã migrate: pnpm db:up && pnpm db:migrate && pnpm test:e2e
 */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { eq, inArray, like } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DB, type Database } from '../src/db/database.module';
import { menuItems, orders, stores, users } from '../src/db/schema';
import { configureApp } from '../src/main';

process.env.NODE_ENV = 'test';

const PREFIX = '0397';
const phone = (n: number) => `${PREFIX}${String(n).padStart(6, '0')}`;
// 2 ca nối nhau phủ 24/24 để test chạy được bất kể giờ nào
const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [
  { dayOfWeek: d, openMinute: 0, closeMinute: 720 },
  { dayOfWeek: d, openMinute: 720, closeMinute: 0 },
]);
const STORE_POS = { lat: 10.7769, lng: 106.7009 };
const NEAR = { lat: 10.7859, lng: 106.7009 }; // ~1 km

describe('Đặt đơn (e2e)', () => {
  let app: NestExpressApplication;
  let http: App;
  let db: Database;
  let merchant: string;
  let customer: string;
  let otherCustomer: string;
  let storeId: string;
  let comTam: { id: string; sizeLon: string; sizeVua: string };
  let tra: string;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function cleanup() {
    const ids = (
      await db
        .select({ id: users.id })
        .from(users)
        .where(like(users.phone, `${PREFIX}%`))
    ).map((u) => u.id);
    if (!ids.length) return;
    const storeIds = (
      await db.select({ id: stores.id }).from(stores).where(inArray(stores.ownerId, ids))
    ).map((s) => s.id);
    if (storeIds.length) await db.delete(orders).where(inArray(orders.storeId, storeIds));
    await db.delete(orders).where(inArray(orders.customerId, ids));
    await db.delete(stores).where(inArray(stores.ownerId, ids));
    await db.delete(users).where(inArray(users.id, ids));
  }

  async function register(n: number, role: 'customer' | 'merchant') {
    const res = await request(http)
      .post('/auth/register')
      .send({ phone: phone(n), name: `Test ${n}`, password: 'secret1', role })
      .expect(201);
    return res.body.accessToken as string;
  }

  const baseOrder = () => ({
    storeId,
    fulfillment: 'delivery' as const,
    ...NEAR,
    deliveryAddress: '10 Test, Quận 1',
    customerName: 'Khách Test',
    customerPhone: '0397 000 003',
    paymentMethod: 'cod' as const,
    items: [
      { menuItemId: comTam.id, quantity: 2, optionIds: [comTam.sizeLon] },
      { menuItemId: tra, quantity: 1, optionIds: [] },
    ],
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
    db = app.get(DB);
    await cleanup();

    merchant = await register(1, 'merchant');
    customer = await register(3, 'customer');
    otherCustomer = await register(4, 'customer');

    const store = await request(http)
      .post('/merchant/store')
      .set(auth(merchant))
      .send({
        name: 'Quán Test Đặt Đơn',
        address: '1 Test, Quận 1',
        ...STORE_POS,
        phone: phone(1),
        fulfillment: 'both',
        deliveryRadiusKm: 3,
        deliveryFee: 15000,
        minOrder: 30000,
      })
      .expect(201);
    storeId = store.body.id;
    await request(http)
      .put('/merchant/store/hours')
      .set(auth(merchant))
      .send({ shifts: ALL_DAY })
      .expect(200);
    await db.update(stores).set({ status: 'approved' }).where(eq(stores.id, storeId));

    const item = await request(http)
      .post('/merchant/menu-items')
      .set(auth(merchant))
      .send({
        name: 'Cơm tấm',
        price: 40000,
        optionGroups: [
          {
            name: 'Size',
            minSelect: 1,
            maxSelect: 1,
            options: [
              { name: 'Vừa', extraPrice: 0 },
              { name: 'Lớn', extraPrice: 10000 },
            ],
          },
        ],
      })
      .expect(201);
    const opts = item.body.optionGroups[0].options;
    comTam = { id: item.body.id, sizeVua: opts[0].id, sizeLon: opts[1].id };
    tra = (
      await request(http)
        .post('/merchant/menu-items')
        .set(auth(merchant))
        .send({ name: 'Trà đá', price: 3000 })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('quote không cần đăng nhập, server tự tính tiền', async () => {
    const { storeId: s, fulfillment, lat, lng, items } = baseOrder();
    const res = await request(http)
      .post('/orders/quote')
      .send({ storeId: s, fulfillment, lat, lng, items })
      .expect(200);
    expect(res.body).toMatchObject({
      subtotal: 103000,
      deliveryFee: 15000,
      total: 118000,
      problems: [],
    });
  });

  it('quote báo lỗi ngoài bán kính và thiếu đơn tối thiểu', async () => {
    const res = await request(http)
      .post('/orders/quote')
      .send({
        storeId,
        fulfillment: 'delivery',
        lat: 10.9,
        lng: 106.7,
        items: [{ menuItemId: tra, quantity: 1, optionIds: [] }],
      })
      .expect(200);
    expect(res.body.problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/còn thiếu 27\.000đ/),
        expect.stringMatching(/chỉ giao trong 3 km/),
      ]),
    );
  });

  it('đặt đơn cần đăng nhập và phải là khách', async () => {
    await request(http).post('/orders').send(baseOrder()).expect(401);
    await request(http).post('/orders').set(auth(merchant)).send(baseOrder()).expect(403);
  });

  it('không cho client tự gửi giá', async () => {
    const body = baseOrder();
    (body.items[0] as Record<string, unknown>).price = 1;
    await request(http).post('/orders').set(auth(customer)).send(body).expect(400);
  });

  it('giao hàng thì bắt buộc có địa chỉ', async () => {
    const res = await request(http)
      .post('/orders')
      .set(auth(customer))
      .send({ ...baseOrder(), deliveryAddress: '  ' })
      .expect(400);
    expect(res.body.message).toBe('Vui lòng nhập địa chỉ giao hàng');
  });

  it('chưa chọn size bắt buộc → 400 với lý do rõ ràng', async () => {
    const res = await request(http)
      .post('/orders')
      .set(auth(customer))
      .send({ ...baseOrder(), items: [{ menuItemId: comTam.id, quantity: 1, optionIds: [] }] })
      .expect(400);
    expect(res.body.message).toBe('"Cơm tấm": vui lòng chọn Size');
  });

  let orderId: string;

  it('đặt đơn thành công → PENDING, có mã đơn, lưu bản chụp món', async () => {
    const res = await request(http)
      .post('/orders')
      .set(auth(customer))
      .send(baseOrder())
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'PENDING',
      total: 118000,
      customerPhone: '0397000003',
      store: { id: storeId, name: 'Quán Test Đặt Đơn' },
    });
    expect(res.body.code).toMatch(/^NF\d{6}-[A-Z2-9]{4}$/);
    expect(res.body.store).not.toHaveProperty('ownerId');
    expect(res.body.items[0]).toMatchObject({
      nameSnapshot: 'Cơm tấm',
      priceSnapshot: 50000,
      quantity: 2,
      lineTotal: 100000,
      optionsSnapshot: [{ group: 'Size', option: 'Lớn', extraPrice: 10000 }],
    });
    expect(res.body.statusLogs).toHaveLength(1);
    orderId = res.body.id;
  });

  it('quán đổi giá sau đó không ảnh hưởng đơn cũ', async () => {
    await db.update(menuItems).set({ price: 99000 }).where(eq(menuItems.id, comTam.id));
    const res = await request(http).get(`/orders/${orderId}`).set(auth(customer)).expect(200);
    expect(res.body.items[0].priceSnapshot).toBe(50000);
    await db.update(menuItems).set({ price: 40000 }).where(eq(menuItems.id, comTam.id));
  });

  it('khách khác không xem được đơn (404), chủ quán xem được', async () => {
    await request(http).get(`/orders/${orderId}`).set(auth(otherCustomer)).expect(404);
    await request(http).get(`/orders/${orderId}`).set(auth(merchant)).expect(200);
  });

  it('lịch sử đơn của khách', async () => {
    const res = await request(http).get('/orders/me').set(auth(customer)).expect(200);
    expect(res.body[0]).toMatchObject({
      id: orderId,
      itemCount: 3,
      summary: '2× Cơm tấm, 1× Trà đá',
      store: { name: 'Quán Test Đặt Đơn' },
    });
    const other = await request(http).get('/orders/me').set(auth(otherCustomer)).expect(200);
    expect(other.body).toEqual([]);
  });

  it('khách huỷ đơn đang chờ; huỷ lần 2 bị chặn', async () => {
    const res = await request(http)
      .post(`/orders/${orderId}/cancel`)
      .set(auth(customer))
      .send({ reason: 'Đặt nhầm' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'CANCELLED', cancelReason: 'Đặt nhầm' });
    expect(res.body.statusLogs.map((l: { toStatus: string }) => l.toStatus)).toEqual([
      'PENDING',
      'CANCELLED',
    ]);
    await request(http).post(`/orders/${orderId}/cancel`).set(auth(customer)).send({}).expect(403);
  });

  it('khách khác không huỷ được đơn của người khác', async () => {
    const created = await request(http)
      .post('/orders')
      .set(auth(customer))
      .send(baseOrder())
      .expect(201);
    await request(http)
      .post(`/orders/${created.body.id}/cancel`)
      .set(auth(otherCustomer))
      .send({})
      .expect(404);
  });

  it('tối đa 3 đơn đang chờ cùng lúc', async () => {
    // Đã có 1 đơn PENDING từ test trước
    await request(http).post('/orders').set(auth(customer)).send(baseOrder()).expect(201);
    await request(http).post('/orders').set(auth(customer)).send(baseOrder()).expect(201);
    const res = await request(http)
      .post('/orders')
      .set(auth(customer))
      .send(baseOrder())
      .expect(409);
    expect(res.body.message).toMatch(/3 đơn chờ/);
  });

  it('quán tắt nhận đơn → không đặt được', async () => {
    await request(http)
      .patch('/merchant/store/accepting')
      .set(auth(merchant))
      .send({ isAcceptingOrders: false })
      .expect(200);
    const res = await request(http)
      .post('/orders')
      .set(auth(otherCustomer))
      .send(baseOrder())
      .expect(400);
    expect(res.body.message).toBe('Quán đang tạm ngưng nhận đơn');
  });

  it('danh sách quán có khoảng cách khi gửi vị trí', async () => {
    const res = await request(http).get(`/stores?lat=${NEAR.lat}&lng=${NEAR.lng}`).expect(200);
    const mine = res.body.find((s: { id: string }) => s.id === storeId);
    expect(mine.distanceKm).toBeCloseTo(1, 0);
  });
});
