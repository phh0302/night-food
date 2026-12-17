import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq } from 'drizzle-orm';
import * as webpush from 'web-push';
import { WebPushError } from 'web-push';
import type { Env } from '../config/env';
import { InjectDb, type Database } from '../db/database.module';
import { pushSubscriptions } from '../db/schema';

export interface PushMessage {
  title: string;
  body: string;
  /** Trang mở ra khi bấm vào thông báo */
  url: string;
  /** Thông báo cùng tag sẽ thay thế nhau thay vì chồng lên */
  tag?: string;
}

export interface SubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private enabled = false;

  constructor(
    @InjectDb() private readonly db: Database,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit() {
    const publicKey = this.config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = this.config.get('VAPID_PRIVATE_KEY', { infer: true });
    if (!publicKey || !privateKey) {
      this.logger.warn('Chưa có VAPID key nên thông báo đẩy đang tắt. Tạo key: pnpm push:keys');
      return;
    }
    webpush.setVapidDetails(
      this.config.get('VAPID_SUBJECT', { infer: true }),
      publicKey,
      privateKey,
    );
    this.enabled = true;
  }

  get publicKey(): string | null {
    return this.enabled ? this.config.get('VAPID_PUBLIC_KEY', { infer: true }) : null;
  }

  async subscribe(userId: string, sub: SubscriptionInput, userAgent?: string) {
    // endpoint là duy nhất: thiết bị đăng nhập tài khoản khác thì chuyển sang tài khoản mới
    await this.db
      .insert(pushSubscriptions)
      .values({
        userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        userAgent: userAgent?.slice(0, 255),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      });
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
  }

  /** Gửi tới mọi thiết bị của một người. Không bao giờ ném lỗi: thông báo hỏng không được làm hỏng đơn. */
  async sendToUser(userId: string, message: PushMessage): Promise<void> {
    if (!this.enabled) return;
    try {
      const subs = await this.db.query.pushSubscriptions.findMany({
        where: eq(pushSubscriptions.userId, userId),
      });
      const payload = JSON.stringify(message);
      await Promise.all(
        subs.map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
              { TTL: 300, urgency: 'high' },
            );
          } catch (err) {
            // 404/410: thiết bị đã huỷ đăng ký → xoá
            if (err instanceof WebPushError && [404, 410].includes(err.statusCode)) {
              await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
            } else {
              this.logger.warn(`Gửi thông báo thất bại: ${(err as Error).message}`);
            }
          }
        }),
      );
    } catch (err) {
      this.logger.error(`Lỗi gửi thông báo: ${(err as Error).message}`);
    }
  }
}
