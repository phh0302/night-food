import { Injectable } from '@nestjs/common';
import { SocketEvents, socketRooms } from '@night-food/shared';
import { RealtimeGateway } from './realtime.gateway';

/** Gửi sự kiện xuống trình duyệt; các service khác dùng lớp này thay vì gọi socket trực tiếp */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  private get server() {
    return this.gateway.server;
  }

  orderNew(storeId: string, order: unknown) {
    this.server?.to(socketRooms.store(storeId)).emit(SocketEvents.ORDER_NEW, order);
  }

  /** Báo cho cả quán và khách của đơn */
  orderUpdated(storeId: string, customerId: string, order: unknown) {
    this.server
      ?.to([socketRooms.store(storeId), socketRooms.user(customerId)])
      .emit(SocketEvents.ORDER_UPDATED, order);
  }
}
