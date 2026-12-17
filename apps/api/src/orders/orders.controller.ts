import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CancelOrderDto, CreateOrderDto, QuoteOrderDto } from './dto/order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Xem trước tiền và các lỗi (quán đóng, thiếu đơn tối thiểu…) – không cần đăng nhập */
  @Public()
  @HttpCode(200)
  @Post('quote')
  quote(@Body() dto: QuoteOrderDto) {
    return this.orders.quote(dto);
  }

  @Roles('customer')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user.id, dto);
  }

  @Roles('customer')
  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.orders.listForCustomer(user.id);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.findForUser(id, user);
  }

  @Roles('customer')
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancelByCustomer(id, user.id, dto.reason);
  }
}
