import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(16, 'cần ít nhất 16 ký tự'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  TZ: z.string().default('Asia/Ho_Chi_Minh'),
  /** Quán không phản hồi sau bấy nhiêu giây thì đơn tự huỷ (EXPIRED) */
  ORDER_ACCEPT_TIMEOUT_SECONDS: z.coerce.number().int().min(10).default(300),
  /** Khoá Web Push; để trống thì tắt thông báo đẩy. Tạo bằng: pnpm push:keys */
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@nightfood.local'),
});

export type Env = z.infer<typeof envSchema>;

/** Dùng cho ConfigModule: dừng app ngay nếu thiếu hoặc sai biến môi trường. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Biến môi trường không hợp lệ:\n${issues}`);
  }
  return parsed.data;
}
