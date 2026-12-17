import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { type OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { socketRooms } from '@night-food/shared';
import { eq } from 'drizzle-orm';
import type { Server, Socket } from 'socket.io';
import type { AccessTokenPayload } from '../auth/auth.service';
import { InjectDb, type Database } from '../db/database.module';
import { stores } from '../db/schema';

/**
 * Kết nối realtime. Trình duyệt gửi access token khi kết nối:
 *   io(API_URL, { auth: { token } })
 * Chủ quán tự vào room của quán mình, khách vào room của chính mình.
 * Server chỉ đẩy dữ liệu xuống, client không gửi lệnh gì lên qua socket.
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwt: JwtService,
    @InjectDb() private readonly db: Database,
  ) {}

  async handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: string } | undefined)?.token;
    let payload: AccessTokenPayload;
    try {
      if (!token) throw new Error('missing');
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      // Client sẽ thấy 'unauthorized', tự lấy token mới rồi kết nối lại
      client.emit('auth_error', 'unauthorized');
      client.disconnect(true);
      return;
    }

    client.data.userId = payload.sub;
    client.data.role = payload.role;

    if (payload.role === 'merchant') {
      const store = await this.db.query.stores.findFirst({
        where: eq(stores.ownerId, payload.sub),
        columns: { id: true },
      });
      if (store) await client.join(socketRooms.store(store.id));
    } else {
      await client.join(socketRooms.user(payload.sub));
    }
    client.emit('ready');
    this.logger.debug(`Kết nối ${payload.role} ${payload.sub}`);
  }
}
