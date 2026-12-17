import { Body, Controller, Get, Patch, Post, Put } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateStoreDto, SetAcceptingDto, SetHoursDto, UpdateStoreDto } from './dto/store.dto';
import { StoresService } from './stores.service';

@Roles('merchant')
@Controller('merchant/store')
export class MerchantStoreController {
  constructor(private readonly stores: StoresService) {}

  /** Trả về null nếu chủ quán chưa tạo quán */
  @Get()
  async get(@CurrentUser() user: AuthUser) {
    return { store: await this.stores.findByOwner(user.id) };
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStoreDto) {
    return this.stores.create(user.id, dto);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateStoreDto) {
    return this.stores.update(user.id, dto);
  }

  @Patch('accepting')
  setAccepting(@CurrentUser() user: AuthUser, @Body() dto: SetAcceptingDto) {
    return this.stores.setAccepting(user.id, dto.isAcceptingOrders);
  }

  @Put('hours')
  setHours(@CurrentUser() user: AuthUser, @Body() dto: SetHoursDto) {
    return this.stores.setHours(user.id, dto.shifts);
  }
}
