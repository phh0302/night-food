/**
 * Test realtime + xử lý đơn phía quán + tự huỷ đơn, với Postgres và Redis thật.
 * Cần: pnpm db:up && pnpm db:migrate && pnpm test:e2e
 */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { eq, inArray, like } from 'drizzle-orm';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DB, type Database } from '../src/db/database.module';
import { orders, pushSubscriptions, stores, users } from '../src/db/schema';
import { configureApp } from '../src/main';
import { OrderExpiryWorker } from '../src/orders/order-expiry';

process.env.NODE_ENV = 'test';

const PREFIX = '0396';
const phone = (n: number) => `${PREFIX}${String(n).padStart(6, '0')}`;
const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [
  { dayOfWeek: d, openMinute: 0, closeMinute: 720 },
  { dayOfWeek: d, openMinute: 720, closeMinute: 0 },
]);

interface OrderEvent {
  id: string;
  code: string;
  status: string;
  items: { name: string; quantity: number }[];
  expiresAt: string | null;
}

/** Chờ socket nhận sự kiện thoả điều kiện, quá hạn thì báo lỗi rõ ràng */
function waitFor<T>(socket: Socket, event: string, match: (p: T) => boolean, ms = 5000) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Không nhận được ${event} sau ${ms}ms`)), ms);
    const handler = (payload: T) => {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

describe('Realtime & xử lý đơn (e2e)', () => {
  let app: NestExpressApplication;
  let http: App;
  let db: Database;
  let url: string;
  let merchant: string;
  let otherMerchant: string;
  let customer: string;
  let storeId: string;
  let itemId: string;
  const sockets: Socket[] = [];

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const connect = (token?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const s = io(url, {
        auth: token ? { token } : {},
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(s);
      s.once('ready', () => resolve(s));
      s.once('auth_error', () => reject(new Error('auth_error')));
      s.once('connect_error', reject);
    });

  const placeOrder = (fulfillment: 'delivery' | 'pickup' = 'pickup') =>
    request(http)
      .post('/orders')
      .set(auth(customer))
      .send({
        storeId,
        fulfillment,
        ...(fulfillment === 'delivery'
          ? { lat: 10.78, lng: 106.7009, deliveryAddress: '1 Test' }
          : {}),
        customerName: 'Khách RT',
        customerPhone: phone(3),
        paymentMethod: 'cod',
        items: [{ menuItemId: itemId, quantity: 2, optionIds: [] }],
      })
      .expect(201);

  const setStatus = (id: string, status: string, token = merchant, reason?: string) =>
    request(http).patch(`/merchant/orders/${id}/status`).set(auth(token)).send({ status, reason });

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
    await db.delete(stores).where(inArray(stores.ownerId, ids));
    await db.delete(users).where(inArray(users.id, ids));
  }

  async function register(n: number, role: 'customer' | 'merchant') {
    return (
      await request(http)
        .post('/auth/register')
        .send({ phone: phone(n), name: `RT ${n}`, password: 'secret1', role })
        .expect(201)
    ).body.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0); // cần cổng thật cho socket
    http = app.getHttpServer();
    url = `http://127.0.0.1:${(http as unknown as { address(): AddressInfo }).address().port}`;
    db = app.get(DB);
    await cleanup();

    merchant = await register(1, 'merchant');
    otherMerchant = await register(2, 'merchant');
    customer = await register(3, 'customer');

    storeId = (
      await request(http)
        .post('/merchant/store')
        .set(auth(merchant))
        .send({
          name: 'Quán Realtime',
          address: '1 Test, Quận 1',
          lat: 10.7769,
          lng: 106.7009,
          phone: phone(1),
          fulfillment: 'both',
          deliveryRadiusKm: 3,
          deliveryFee: 10000,
          minOrder: 0,
        })
        .expect(201)
    ).body.id;
    await request(http)
      .post('/merchant/store')
      .set(auth(otherMerchant))
      .send({
        name: 'Quán Khác',
        address: '2 Test, Quận 1',
        lat: 10.7769,
        lng: 106.7009,
        phone: phone(2),
        fulfillment: 'both',
        deliveryRadiusKm: 3,
        deliveryFee: 0,
        minOrder: 0,
      })
      .expect(201);
    await request(http).put('/merchant/store/hours').set(auth(merchant)).send({ shifts: ALL_DAY });
    await db.update(stores).set({ status: 'approved' }).where(eq(stores.id, storeId));
    itemId = (
      await request(http)
        .post('/merchant/menu-items')
        .set(auth(merchant))
        .send({ name: 'Bánh mì', price: 20000 })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    delete process.env.ORDER_ACCEPT_TIMEOUT_SECONDS;
    await cleanup();
    await app.close();
  });

  it('từ chối kết nối không có token hoặc token giả', async () => {
    await expect(connect()).rejects.toThrow('auth_error');
    await expect(connect('token-gia')).rejects.toThrow('auth_error');
  });

  it('đơn mới hiện ngay ở quán, kèm hạn chót tự huỷ', async () => {
    const ms = await connect(merchant);
    const wait = waitFor<OrderEvent>(ms, 'order:new', () => true);
    const created = await placeOrder();
    const ev = await wait;
    expect(ev).toMatchObject({
      id: created.body.id,
      code: created.body.code,
      status: 'PENDING',
      items: [{ name: 'Bánh mì', quantity: 2 }],
    });
    const left = new Date(ev.expiresAt!).getTime() - Date.now();
    expect(left).toBeGreaterThan(250_000);
    expect(left).toBeLessThanOrEqual(300_000);
  });

  it('chủ quán khác không nhận được đơn của quán này', async () => {
    const other = await connect(otherMerchant);
    let leaked = false;
    other.on('order:new', () => (leaked = true));
    const ms = await connect(merchant);
    const wait = waitFor<OrderEvent>(ms, 'order:new', () => true);
    await placeOrder();
    await wait;
    await new Promise((r) => setTimeout(r, 200));
    expect(leaked).toBe(false);
    const list = await request(http).get('/merchant/orders').set(auth(otherMerchant)).expect(200);
    expect(list.body).toEqual([]);
  });

  it('quán nhận đơn → khách thấy ngay; đi hết luồng giao hàng', async () => {
    const cs = await connect(customer);
    const order = (await placeOrder('delivery')).body;

    // Không được nhảy cóc
    const skip = await setStatus(order.id, 'DELIVERING').expect(400);
    expect(skip.body.message).toMatch(/Không thể chuyển/);
    // Chủ quán khác không đụng được
    await setStatus(order.id, 'ACCEPTED', otherMerchant).expect(404);

    const accepted = waitFor<OrderEvent>(cs, 'order:updated', (p) => p.id === order.id);
    await setStatus(order.id, 'ACCEPTED').expect(200);
    expect((await accepted).status).toBe('ACCEPTED');

    // Đơn giao hàng không có bước READY
    await setStatus(order.id, 'PREPARING').expect(200);
    await setStatus(order.id, 'READY').expect(400);
    await setStatus(order.id, 'DELIVERING').expect(200);

    const done = waitFor<OrderEvent>(cs, 'order:updated', (p) => p.status === 'COMPLETED');
    await setStatus(order.id, 'COMPLETED').expect(200);
    await done;

    const detail = await request(http).get(`/orders/${order.id}`).set(auth(customer)).expect(200);
    expect(detail.body).toMatchObject({
      status: 'COMPLETED',
      paymentStatus: 'paid',
      expiresAt: null,
    });
    expect(detail.body.acceptedAt).toBeTruthy();
    expect(detail.body.statusLogs.map((l: { toStatus: string }) => l.toStatus)).toEqual([
      'PENDING',
      'ACCEPTED',
      'PREPARING',
      'DELIVERING',
      'COMPLETED',
    ]);

    // Khách không huỷ được đơn đã xong
    await request(http).post(`/orders/${order.id}/cancel`).set(auth(customer)).send({}).expect(403);

    const history = await request(http)
      .get('/merchant/orders?scope=history')
      .set(auth(merchant))
      .expect(200);
    expect(history.body.map((o: { id: string }) => o.id)).toContain(order.id);
  });

  it('quán từ chối kèm lý do', async () => {
    const order = (await placeOrder()).body;
    await setStatus(order.id, 'REJECTED', merchant, 'Hết bánh mì').expect(200);
    const detail = await request(http).get(`/orders/${order.id}`).set(auth(customer)).expect(200);
    expect(detail.body).toMatchObject({ status: 'REJECTED', cancelReason: 'Hết bánh mì' });
  });

  it('khách huỷ → quán thấy ngay', async () => {
    const ms = await connect(merchant);
    const order = (await placeOrder()).body;
    const wait = waitFor<OrderEvent>(ms, 'order:updated', (p) => p.id === order.id);
    await request(http).post(`/orders/${order.id}/cancel`).set(auth(customer)).send({}).expect(200);
    expect((await wait).status).toBe('CANCELLED');
  });

  it('2 người bấm "nhận đơn" cùng lúc: chỉ 1 lần thành công', async () => {
    const order = (await placeOrder()).body;
    const results = await Promise.all([
      setStatus(order.id, 'ACCEPTED'),
      setStatus(order.id, 'ACCEPTED'),
    ]);
    const codes = results.map((r) => r.status).sort();
    expect(codes[0]).toBe(200);
    expect([400, 409]).toContain(codes[1]);
    const detail = await request(http).get(`/orders/${order.id}`).set(auth(customer));
    expect(
      detail.body.statusLogs.filter((l: { toStatus: string }) => l.toStatus === 'ACCEPTED'),
    ).toHaveLength(1);
    await setStatus(order.id, 'PREPARING');
  });

  it('quét định kỳ huỷ đơn quá hạn (khi Redis mất job)', async () => {
    const order = (await placeOrder()).body;
    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - 10 * 60_000) })
      .where(eq(orders.id, order.id));
    const expired = await app.get(OrderExpiryWorker).sweep();
    expect(expired).toBeGreaterThanOrEqual(1);
    const detail = await request(http).get(`/orders/${order.id}`).set(auth(customer));
    expect(detail.body).toMatchObject({
      status: 'EXPIRED',
      cancelReason: 'Quán không phản hồi kịp thời',
    });
    expect(detail.body.statusLogs.at(-1).changedBy).toBeNull();
  });

  it('BullMQ tự huỷ đơn khi quán không phản hồi (hết hạn 2 giây)', async () => {
    process.env.ORDER_ACCEPT_TIMEOUT_SECONDS = '2';
    const cs = await connect(customer);
    const order = (await placeOrder()).body;
    const ev = await waitFor<OrderEvent>(
      cs,
      'order:updated',
      (p) => p.id === order.id && p.status === 'EXPIRED',
      10_000,
    );
    expect(ev.status).toBe('EXPIRED');
    delete process.env.ORDER_ACCEPT_TIMEOUT_SECONDS;
  }, 15_000);

  it('quán nhận đơn trước khi hết hạn thì không bị huỷ', async () => {
    process.env.ORDER_ACCEPT_TIMEOUT_SECONDS = '2';
    const order = (await placeOrder()).body;
    await setStatus(order.id, 'ACCEPTED').expect(200);
    await new Promise((r) => setTimeout(r, 3500));
    const detail = await request(http).get(`/orders/${order.id}`).set(auth(customer));
    expect(detail.body.status).toBe('ACCEPTED');
    delete process.env.ORDER_ACCEPT_TIMEOUT_SECONDS;
  }, 10_000);

  it('đăng ký / huỷ thông báo đẩy', async () => {
    const pk = await request(http).get('/push/public-key').expect(200);
    expect(pk.body).toHaveProperty('publicKey');

    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint-0396',
      keys: { p256dh: 'BPx-test-key', auth: 'auth-test' },
    };
    await request(http).post('/push/subscribe').send(sub).expect(401);
    await request(http).post('/push/subscribe').set(auth(merchant)).send(sub).expect(204);
    // Đăng ký lại cùng thiết bị không tạo dòng trùng
    await request(http).post('/push/subscribe').set(auth(merchant)).send(sub).expect(204);
    const rows = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, sub.endpoint));
    expect(rows).toHaveLength(1);

    await request(http)
      .post('/push/subscribe')
      .set(auth(merchant))
      .send({ ...sub, endpoint: 'http://khong-an-toan.com/x' })
      .expect(400);

    await request(http)
      .delete('/push/subscribe')
      .set(auth(merchant))
      .send({ endpoint: sub.endpoint })
      .expect(204);
    expect(
      await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, sub.endpoint)),
    ).toHaveLength(0);
  });
});
