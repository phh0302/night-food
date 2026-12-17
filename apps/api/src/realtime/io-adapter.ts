import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import type { Env } from '../config/env';

/** Socket.IO dùng cùng danh sách CORS với REST API */
export class ConfiguredIoAdapter extends IoAdapter {
  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    const origin = this.app
      .get(ConfigService<Env, true>)
      .get('CORS_ORIGIN', { infer: true })
      .split(',');
    return super.createIOServer(port, {
      ...options,
      cors: { origin, credentials: true },
      pingInterval: 20_000,
      pingTimeout: 20_000,
    });
  }
}
