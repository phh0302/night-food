/**
 * Test luồng quán: chủ quán tạo quán, giờ mở cửa, menu; admin duyệt; quán hiện công khai.
 * Cần Postgres đã migrate: pnpm db:up && pnpm db:migrate && pnpm test:e2e
 */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import { inArray, like } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DB, type Database } from '../src/db/database.module';
import { stores, users } from '../src/db/schema';
import { configureApp } from '../src/main';

process.env.NODE_ENV = 'test';

const PREFIX = '0398';
const phone = (n: number) => `${PREFIX}${String(n).padStart(6, '0')}`;

const STORE = {
  name: 'Quán Test Đêm Khuya',
  address: '1 Đường Test, Quận 1, TP.HCM',
  lat: 10.7769,
  lng: 106.7009,
  phone: '0398 000 001',
  fulfillment: 'both',
  deliveryRadiusKm: 3,
  deliveryFee: 15000,
  minOrder: 30000,
};

// 1x1 PNG hợp lệ
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Quán & menu (e2e)', () => {
  let app: NestExpressApplication;
  let http: App;
  let db: Database;
  let merchant: string;
  let otherMerchant: string;
  let customer: string;
  let admin: string;
  let storeId: string;
  let storeSlug: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function cleanup() {
    const ids = (
      await db
        .select({ id: users.id })
        .from(users)
        .where(like(users.phone, `${PREFIX}%`))
    ).map((u) => u.id);
    if (ids.length) {
      await db.delete(stores).where(inArray(stores.ownerId, ids));
      await db.delete(users).where(inArray(users.id, ids));
    }
  }

  async function register(n: number, role: 'customer' | 'merchant') {
    const res = await request(http)
      .post('/auth/register')
      .send({ phone: phone(n), name: `Test ${n}`, password: 'secret1', role })
      .expect(201);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
    db = app.get(DB);
    await cleanup();

    merchant = await register(1, 'merchant');
    otherMerchant = await register(2, 'merchant');
    customer = await register(3, 'customer');
    // Admin không tự đăng ký được: tạo thẳng trong DB
    await db.insert(users).values({
      phone: phone(9),
      name: 'Admin Test',
      role: 'admin',
      passwordHash: await bcrypt.hash('secret1', 4),
    });
    admin = (
      await request(http)
        .post('/auth/login')
        .send({ phone: phone(9), password: 'secret1' })
    ).body.accessToken;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  // ---------- Tạo quán ----------

  it('chủ quán mới chưa có quán', async () => {
    const res = await request(http).get('/merchant/store').set(auth(merchant)).expect(200);
    expect(res.body.store).toBeNull();
  });

  it('khách không vào được trang chủ quán', async () => {
    await request(http).get('/merchant/store').set(auth(customer)).expect(403);
  });

  it('báo lỗi khi thiếu vị trí', async () => {
    const res = await request(http)
      .post('/merchant/store')
      .set(auth(merchant))
      .send({ ...STORE, lat: undefined })
      .expect(400);
    expect(res.body.message[0]).toMatch(/bản đồ/);
  });

  it('tạo quán → chờ duyệt, slug tiếng Việt không dấu, chuẩn hoá SĐT', async () => {
    const res = await request(http)
      .post('/merchant/store')
      .set(auth(merchant))
      .send(STORE)
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'pending',
      slug: 'quan-test-dem-khuya',
      phone: phone(1),
      hours: [],
      isOpenNow: false,
    });
    storeId = res.body.id;
    storeSlug = res.body.slug;
  });

  it('không tạo được quán thứ hai', async () => {
    await request(http).post('/merchant/store').set(auth(merchant)).send(STORE).expect(409);
  });

  it('chủ quán không tự duyệt quán được (status bị loại khỏi body)', async () => {
    await request(http)
      .patch('/merchant/store')
      .set(auth(merchant))
      .send({ status: 'approved' })
      .expect(400);
  });

  // ---------- Giờ mở cửa ----------

  it('từ chối ca chồng nhau', async () => {
    const res = await request(http)
      .put('/merchant/store/hours')
      .set(auth(merchant))
      .send({
        shifts: [
          { dayOfWeek: 1, openMinute: 1200, closeMinute: 180 },
          { dayOfWeek: 2, openMinute: 120, closeMinute: 600 },
        ],
      })
      .expect(400);
    expect(res.body.message).toMatch(/chồng/);
  });

  it('lưu lịch mở cả ngày mọi ngày (00:00 → 23:59)', async () => {
    const shifts = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
      dayOfWeek: d,
      openMinute: 0,
      closeMinute: 1439,
    }));
    const res = await request(http)
      .put('/merchant/store/hours')
      .set(auth(merchant))
      .send({ shifts })
      .expect(200);
    expect(res.body.hours).toHaveLength(7);
  });

  // ---------- Menu ----------

  let categoryId: string;
  let itemId: string;

  it('tạo danh mục', async () => {
    const res = await request(http)
      .post('/merchant/categories')
      .set(auth(merchant))
      .send({ name: '  Món chính  ' })
      .expect(201);
    expect(res.body.name).toBe('Món chính');
    categoryId = res.body.id;
  });

  it('từ chối nhóm tuỳ chọn có tối đa > số lựa chọn', async () => {
    const res = await request(http)
      .post('/merchant/menu-items')
      .set(auth(merchant))
      .send({
        name: 'Mì',
        price: 30000,
        optionGroups: [
          { name: 'Size', minSelect: 1, maxSelect: 3, options: [{ name: 'Vừa', extraPrice: 0 }] },
        ],
      })
      .expect(400);
    expect(res.body.message).toMatch(/tối đa/);
  });

  it('tạo món có nhóm tuỳ chọn', async () => {
    const res = await request(http)
      .post('/merchant/menu-items')
      .set(auth(merchant))
      .send({
        name: 'Mì cay',
        price: 45000,
        categoryId,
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
    expect(res.body.optionGroups[0].options.map((o: { name: string }) => o.name)).toEqual([
      'Vừa',
      'Lớn',
    ]);
    itemId = res.body.id;
  });

  it('sửa món: thay toàn bộ nhóm tuỳ chọn', async () => {
    const res = await request(http)
      .patch(`/merchant/menu-items/${itemId}`)
      .set(auth(merchant))
      .send({
        price: 49000,
        optionGroups: [
          {
            name: 'Topping',
            minSelect: 0,
            maxSelect: 2,
            options: [
              { name: 'Trứng', extraPrice: 5000 },
              { name: 'Xúc xích', extraPrice: 8000 },
            ],
          },
        ],
      })
      .expect(200);
    expect(res.body.price).toBe(49000);
    expect(res.body.optionGroups).toHaveLength(1);
    expect(res.body.optionGroups[0].name).toBe('Topping');
  });

  it('chủ quán khác không sửa được món của quán này', async () => {
    await request(http).post('/merchant/store').set(auth(otherMerchant)).send(STORE).expect(201);
    await request(http)
      .patch(`/merchant/menu-items/${itemId}`)
      .set(auth(otherMerchant))
      .send({ price: 1 })
      .expect(404);
  });

  it('quán khác cùng tên có slug khác', async () => {
    const res = await request(http).get('/merchant/store').set(auth(otherMerchant)).expect(200);
    expect(res.body.store.slug).toBe('quan-test-dem-khuya-2');
  });

  it('tắt món hết hàng', async () => {
    const res = await request(http)
      .patch(`/merchant/menu-items/${itemId}/availability`)
      .set(auth(merchant))
      .send({ isAvailable: false })
      .expect(200);
    expect(res.body.isAvailable).toBe(false);
  });

  // ---------- Upload ----------

  it('upload ảnh PNG → trả đường dẫn, mở được', async () => {
    const res = await request(http)
      .post('/merchant/uploads')
      .set(auth(merchant))
      .attach('file', PNG_1PX, 'mon.png')
      .expect(201);
    expect(res.body.url).toMatch(/^\/uploads\/[\w-]+\.png$/);
    await request(http).get(res.body.url).expect(200).expect('Content-Type', /png/);
  });

  it('từ chối file không phải ảnh dù đổi đuôi .png', async () => {
    await request(http)
      .post('/merchant/uploads')
      .set(auth(merchant))
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'hack.png')
      .expect(400);
  });

  // ---------- Duyệt & công khai ----------

  it('quán chờ duyệt chưa hiện công khai', async () => {
    const res = await request(http).get('/stores').expect(200);
    expect(res.body.map((s: { id: string }) => s.id)).not.toContain(storeId);
    await request(http).get(`/stores/${storeSlug}`).expect(404);
  });

  it('chỉ admin xem được danh sách chờ duyệt', async () => {
    await request(http).get('/admin/stores').set(auth(merchant)).expect(403);
    const res = await request(http)
      .get('/admin/stores?status=pending')
      .set(auth(admin))
      .expect(200);
    const mine = res.body.find((s: { id: string }) => s.id === storeId);
    expect(mine).toMatchObject({ ownerPhone: phone(1), menuItemCount: 1 });
  });

  it('admin duyệt → quán hiện công khai, đang mở, có menu', async () => {
    await request(http)
      .patch(`/admin/stores/${storeId}/status`)
      .set(auth(admin))
      .send({ status: 'approved' })
      .expect(200);

    const list = await request(http).get('/stores').expect(200);
    const found = list.body.find((s: { id: string }) => s.id === storeId);
    // Mở 00:00–23:59 mỗi ngày nên chỉ đóng đúng phút 23:59
    expect(found).toMatchObject({ slug: storeSlug, isAcceptingOrders: true });

    const detail = await request(http).get(`/stores/${storeSlug}`).expect(200);
    expect(detail.body.menuItems).toHaveLength(1);
    expect(detail.body.categories[0].name).toBe('Món chính');
    expect(detail.body).not.toHaveProperty('ownerId');
  });

  it('tắt nhận đơn → quán không còn "đang mở"', async () => {
    const res = await request(http)
      .patch('/merchant/store/accepting')
      .set(auth(merchant))
      .send({ isAcceptingOrders: false })
      .expect(200);
    expect(res.body.isOpenNow).toBe(false);
  });

  it('admin tạm khoá → quán biến mất khỏi trang công khai', async () => {
    await request(http)
      .patch(`/admin/stores/${storeId}/status`)
      .set(auth(admin))
      .send({ status: 'suspended' })
      .expect(200);
    await request(http).get(`/stores/${storeSlug}`).expect(404);
  });

  it('xoá danh mục → món chuyển sang chưa phân loại', async () => {
    await request(http)
      .delete(`/merchant/categories/${categoryId}`)
      .set(auth(merchant))
      .expect(204);
    const menu = await request(http).get('/merchant/menu').set(auth(merchant)).expect(200);
    expect(menu.body.categories).toHaveLength(0);
    expect(menu.body.items[0].categoryId).toBeNull();
  });

  it('xoá món', async () => {
    await request(http).delete(`/merchant/menu-items/${itemId}`).set(auth(merchant)).expect(204);
    await request(http).delete(`/merchant/menu-items/${itemId}`).set(auth(merchant)).expect(404);
  });
});
