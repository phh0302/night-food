import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { createDb, type Database } from './client';

export const DB = Symbol('DB');
const DB_CONNECTION = Symbol('DB_CONNECTION');
type Connection = ReturnType<typeof createDb>;

/** Dùng trong service: constructor(@InjectDb() private readonly db: Database) {} */
export const InjectDb = () => Inject(DB);

@Injectable()
class DbShutdown implements OnApplicationShutdown {
  constructor(@Inject(DB_CONNECTION) private readonly conn: Connection) {}
  async onApplicationShutdown() {
    await this.conn.client.end({ timeout: 5 });
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DB_CONNECTION,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Connection =>
        createDb(config.get('DATABASE_URL', { infer: true })),
    },
    {
      provide: DB,
      inject: [DB_CONNECTION],
      useFactory: (conn: Connection): Database => conn.db,
    },
    DbShutdown,
  ],
  exports: [DB],
})
export class DatabaseModule {}

export type { Database };
