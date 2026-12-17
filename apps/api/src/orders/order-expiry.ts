/**
 * Tự huỷ đơn khi quán không phản hồi.
 *  - Đường chính: mỗi đơn mới đặt một job trễ trong BullMQ (Redis), đến hạn thì chuyển EXPIRED.
 *  - Lưới an toàn: mỗi phút quét DB một lần, phòng khi Redis tạm chết hoặc job bị mất.
 * Cả hai đều chỉ đổi đơn còn PENDING, nên chạy trùng cũng không sao.
 */
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { and, eq, lt } from 'drizzle-orm';
import type { Env } from '../config/env';
import { InjectDb, type Database } from '../db/database.module';
import { orders } from '../db/schema';
import {
  acceptTimeoutMs,
  ORDER_EXPIRY_QUEUE,
  ORDER_EXPIRY_QUEUE_NAME,
  redisOptions,
} from './order-expiry.queue';
import { OrdersService } from './orders.service';

const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class OrderExpiryWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OrderExpiryWorker.name);
  private worker?: Worker;
  private sweepTimer?: NodeJS.Timeout;
  private lastRedisError = 0;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly orders: OrdersService,
    @InjectDb() private readonly db: Database,
    @Inject(ORDER_EXPIRY_QUEUE) private readonly queue: Queue,
  ) {}

  onApplicationBootstrap() {
    this.worker = new Worker<{ orderId: string }>(
      ORDER_EXPIRY_QUEUE_NAME,
      async (job) => {
        await this.orders.expireIfPending(job.data.orderId);
      },
      {
        connection: {
          ...redisOptions(this.config.get('REDIS_URL', { infer: true })),
          maxRetriesPerRequest: null, // BullMQ Worker bắt buộc
        },
        concurrency: 5,
      },
    );
    this.worker.on('error', (err) => this.logRedisError(err));

    this.sweepTimer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
    setTimeout(() => void this.sweep(), 5_000).unref();
  }

  async onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    // Redis đang mất kết nối thì close() có thể chờ mãi: cho tối đa 2 giây rồi ngắt hẳn
    const within = (p: Promise<unknown> | undefined) =>
      Promise.race([p?.catch(() => {}), new Promise((r) => setTimeout(r, 2_000).unref())]);
    await within(this.worker?.close(true));
    await within(this.queue.close());
    await within(this.worker?.disconnect());
    await within(this.queue.disconnect());
  }

  /** Quét DB tìm đơn PENDING quá hạn (lưới an toàn) */
  async sweep(): Promise<number> {
    try {
      const cutoff = new Date(Date.now() - acceptTimeoutMs());
      const stale = await this.db
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.status, 'PENDING'), lt(orders.createdAt, cutoff)))
        .limit(100);
      for (const o of stale) await this.orders.expireIfPending(o.id);
      return stale.length;
    } catch (err) {
      this.logger.error(`Quét đơn quá hạn lỗi: ${(err as Error).message}`);
      return 0;
    }
  }

  /** Redis mất kết nối thì ghi log tối đa mỗi phút một lần, tránh tràn log */
  private logRedisError(err: Error) {
    if (Date.now() - this.lastRedisError < 60_000) return;
    this.lastRedisError = Date.now();
    this.logger.warn(`Redis lỗi (${err.message}). Đơn quá hạn vẫn được huỷ nhờ quét định kỳ.`);
  }
}
