import { Module } from '@nestjs/common';
import { AdminStoresController } from '../admin/admin-stores.controller';
import { MerchantStoreController } from './merchant-store.controller';
import { PublicStoresController } from './public-stores.controller';
import { StoresService } from './stores.service';

@Module({
  controllers: [MerchantStoreController, PublicStoresController, AdminStoresController],
  providers: [StoresService],
  exports: [StoresService],
})
export class StoresModule {}
