/**
 * Test luồng đăng nhập với database thật.
 * Cần Postgres đang chạy và đã migrate: pnpm db:up && pnpm db:migrate && pnpm test:e2e
 */
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Controller, Get } from '@nestjs/common';
import { eq, like } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { Roles } from '../src/auth/decorators/roles.decorator';
import { DB, type Database } from '../src/db/database.module';
import { refreshTokens, users } from '../src/db/schema';
import { configureApp } from '../src/main';

process.env.NODE_ENV = 'test';

// Route giả chỉ dùng trong test để kiểm tra guard vai trò
@Controller('test-only')
class RoleProbeController {
  @Roles('merchant')
  @Get('merchant')
  merchant() {
    return { ok: true };
  }
}

// Số điện thoại riêng cho test (đầu 039...) để dọn dẹp sau khi chạy
const TEST_PREFIX = '0399';
const phone = (n: number) => `${TEST_PREFIX}${String(n).padStart(6, '0')}`;

const cookieOf = (res: request.Response): string => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((x) => x.startsWith('nf_rt='));
  if (!c) throw new Error('Không có cookie nf_rt');
  return c.split(';')[0];
};

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let http: App;
  let db: Database;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [RoleProbeController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
    db = app.get(DB);
    await db.delete(users).where(like(users.phone, `${TEST_PREFIX}%`));
  });

  afterAll(async () => {
    await db.delete(users).where(like(users.phone, `${TEST_PREFIX}%`));
    await app.close();
  });

  it('đăng ký khách → nhận access token + cookie refresh httpOnly', async () => {
    const res = await request(http)
      .post('/auth/register')
      .send({ phone: '+84 399 000 001', name: 'Khách E2E', password: 'secret1', role: 'customer' })
      .expect(201);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ phone: phone(1), role: 'customer' });
    expect(res.body.user.passwordHash).toBeUndefined();
    const raw = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/Path=\/auth/);
  });

  it('không cho đăng ký trùng số điện thoại', async () => {
    await request(http)
      .post('/auth/register')
      .send({ phone: phone(1), name: 'Trùng', password: 'secret1', role: 'customer' })
      .expect(409);
  });

  it('không cho tự đăng ký làm admin', async () => {
    await request(http)
      .post('/auth/register')
      .send({ phone: phone(2), name: 'Hacker', password: 'secret1', role: 'admin' })
      .expect(400);
  });

  it('từ chối số điện thoại sai định dạng', async () => {
    const res = await request(http)
      .post('/auth/register')
      .send({ phone: '0212345678', name: 'Sai số', password: 'secret1', role: 'customer' })
      .expect(400);
    expect(res.body.message).toBe('Số điện thoại không hợp lệ');
  });

  it('đăng nhập sai mật khẩu → 401, đúng → 200', async () => {
    await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'wrong-pass' })
      .expect(401);
    const res = await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'secret1' })
      .expect(200);
    expect(res.body.user.role).toBe('customer');
  });

  it('/auth/me cần access token', async () => {
    await request(http).get('/auth/me').expect(401);
    const login = await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'secret1' });
    const me = await request(http)
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ phone: phone(1), name: 'Khách E2E' });
  });

  it('refresh xoay vòng token; dùng lại token cũ → thu hồi mọi phiên', async () => {
    const login = await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'secret1' });
    const cookie1 = cookieOf(login);

    const r1 = await request(http).post('/auth/refresh').set('Cookie', cookie1).expect(200);
    const cookie2 = cookieOf(r1);
    expect(cookie2).not.toBe(cookie1);

    // Dùng lại token cũ ngay sau đó (2 tab refresh cùng lúc) → 401 nhưng phiên mới vẫn sống
    await request(http).post('/auth/refresh').set('Cookie', cookie1).expect(401);
    const r2 = await request(http).post('/auth/refresh').set('Cookie', cookie2).expect(200);
    const cookie3 = cookieOf(r2);

    // Giả lập token cũ bị đánh cắp và dùng lại sau 5 phút → thu hồi mọi phiên
    const oldHash = createHash('sha256').update(cookie2.split('=')[1]).digest('hex');
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date(Date.now() - 5 * 60_000) })
      .where(eq(refreshTokens.tokenHash, oldHash));
    await request(http).post('/auth/refresh').set('Cookie', cookie2).expect(401);
    await request(http).post('/auth/refresh').set('Cookie', cookie3).expect(401);
  });

  it('refresh khi chưa có cookie → 204 (khách chưa đăng nhập)', async () => {
    await request(http).post('/auth/refresh').expect(204);
  });

  it('logout thu hồi refresh token', async () => {
    const login = await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'secret1' });
    const cookie = cookieOf(login);
    await request(http).post('/auth/logout').set('Cookie', cookie).expect(204);
    await request(http).post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('guard vai trò: khách bị chặn, chủ quán được vào', async () => {
    const customer = await request(http)
      .post('/auth/login')
      .send({ phone: phone(1), password: 'secret1' });
    await request(http)
      .get('/test-only/merchant')
      .set('Authorization', `Bearer ${customer.body.accessToken}`)
      .expect(403);

    const merchant = await request(http)
      .post('/auth/register')
      .send({ phone: phone(3), name: 'Chủ quán E2E', password: 'secret1', role: 'merchant' })
      .expect(201);
    await request(http)
      .get('/test-only/merchant')
      .set('Authorization', `Bearer ${merchant.body.accessToken}`)
      .expect(200);
  });
});
