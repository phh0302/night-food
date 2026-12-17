import { Module } from '@nestjs/common';
import { MerchantOrdersController } from './merchant-orders.controller';
import { OrderExpiryWorker } from './order-expiry';
import { orderExpiryQueueProvider } from './order-expiry.queue';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  controllers: [OrdersController, MerchantOrdersController],
  providers: [OrdersService, orderExpiryQueueProvider, OrderExpiryWorker],
})
export class OrdersModule {}
