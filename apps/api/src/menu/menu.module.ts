import { Module } from '@nestjs/common';
import { StoresModule } from '../stores/stores.module';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';

@Module({
  imports: [StoresModule],
  controllers: [MenuController],
  providers: [MenuService],
})
export class MenuModule {}
