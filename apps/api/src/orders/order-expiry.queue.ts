/** Hàng đợi hẹn giờ huỷ đơn. Tách riêng khỏi worker để tránh import vòng với OrdersService. */
import { ConfigService } from '@nestjs/config';
import { Queue, type ConnectionOptions } from 'bullmq';
import type { Env } from '../config/env';

export const ORDER_EXPIRY_QUEUE_NAME = 'order-expiry';
export const ORDER_EXPIRY_QUEUE = Symbol('ORDER_EXPIRY_QUEUE');

/**
 * Thời gian chờ quán phản hồi. Đọc lại mỗi lần dùng (không cache) để test có thể
 * đổi ngắn lại; trên thật thì đặt trong .env (mặc định 300 giây).
 */
export function acceptTimeoutMs(): number {
  const seconds = Number(process.env.ORDER_ACCEPT_TIMEOUT_SECONDS);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
}

/** redis://:mat-khau@host:6379/0 → tuỳ chọn kết nối cho BullMQ (BullMQ tự mở và tự đóng kết nối) */
export function redisOptions(url: string): ConnectionOptions {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    tls: u.protocol === 'rediss:' ? {} : undefined,
  };
}

/** Queue dùng để hẹn giờ. Không xếp hàng lệnh khi Redis mất kết nối, để việc đặt đơn không bị treo. */
export const orderExpiryQueueProvider = {
  provide: ORDER_EXPIRY_QUEUE,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>) => {
    const queue = new Queue(ORDER_EXPIRY_QUEUE_NAME, {
      connection: {
        ...redisOptions(config.get('REDIS_URL', { infer: true })),
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
      },
    });
    queue.on('error', () => {}); // lỗi được ghi log ở nơi gọi add()
    return queue;
  },
};
