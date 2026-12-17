import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrdersService } from './orders.service';

class ListQuery {
  @IsOptional()
  @IsIn(['active', 'history'])
  scope: 'active' | 'history' = 'active';
}

/** Chủ quán chỉ được chuyển sang các trạng thái này; bảng chuyển hợp lệ nằm ở package shared */
const MERCHANT_TARGETS = [
  'ACCEPTED',
  'REJECTED',
  'PREPARING',
  'READY',
  'DELIVERING',
  'COMPLETED',
] as const;

class SetStatusDto {
  @IsIn(MERCHANT_TARGETS, { message: 'Trạng thái không hợp lệ' })
  status: (typeof MERCHANT_TARGETS)[number];

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

@Roles('merchant')
@Controller('merchant/orders')
export class MerchantOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListQuery) {
    return this.orders.listForMerchant(u.id, q.scope);
  }

  /** Trả về đơn ở cùng dạng với danh sách / sự kiện realtime, để giao diện cập nhật tại chỗ */
  @Patch(':id/status')
  async setStatus(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetStatusDto,
  ) {
    await this.orders.transition(id, dto.status, { id: u.id, role: 'merchant' }, dto.reason);
    return this.orders.merchantViewById(id);
  }
}
