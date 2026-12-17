import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trim } from '../../stores/dto/store.dto';

export class CartLineDto {
  @IsUUID('4', { message: 'Món không hợp lệ' })
  menuItemId: string;

  @IsInt()
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  @Max(50, { message: 'Mỗi món tối đa 50 phần' })
  quantity: number;

  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID('4', { each: true })
  optionIds: string[];
}

/** Dùng chung cho xem trước (quote) và đặt đơn */
export class QuoteOrderDto {
  @IsUUID('4', { message: 'Quán không hợp lệ' })
  storeId: string;

  @IsIn(['delivery', 'pickup'], { message: 'Hình thức nhận hàng không hợp lệ' })
  fulfillment: 'delivery' | 'pickup';

  @IsArray()
  @ArrayMinSize(1, { message: 'Giỏ hàng đang trống' })
  @ArrayMaxSize(30, { message: 'Giỏ hàng tối đa 30 dòng món' })
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items: CartLineDto[];

  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;
}

export class CreateOrderDto extends QuoteOrderDto {
  @trim()
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'Địa chỉ tối đa 255 ký tự' })
  deliveryAddress?: string;

  @trim()
  @IsString()
  @Length(2, 100, { message: 'Tên người nhận từ 2 đến 100 ký tự' })
  customerName: string;

  @IsString()
  @Length(9, 15, { message: 'Số điện thoại người nhận không hợp lệ' })
  customerPhone: string;

  @trim()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Ghi chú tối đa 500 ký tự' })
  note?: string;

  @IsIn(['cod'], { message: 'Hiện chỉ hỗ trợ trả tiền mặt khi nhận hàng' })
  paymentMethod: 'cod';
}

export class CancelOrderDto {
  @trim()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
