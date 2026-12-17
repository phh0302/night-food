import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

export class CreateStoreDto {
  @trim()
  @IsString()
  @Length(2, 120, { message: 'Tên quán phải từ 2 đến 120 ký tự' })
  name: string;

  @trim()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  description?: string;

  @trim()
  @IsString()
  @Length(5, 255, { message: 'Vui lòng nhập địa chỉ quán' })
  address: string;

  @IsLatitude({ message: 'Vui lòng chọn vị trí quán trên bản đồ' })
  lat: number;

  @IsLongitude({ message: 'Vui lòng chọn vị trí quán trên bản đồ' })
  lng: number;

  @IsString()
  @Length(9, 15, { message: 'Số điện thoại quán không hợp lệ' })
  phone: string;

  @IsIn(['delivery', 'pickup', 'both'], { message: 'Hình thức bán không hợp lệ' })
  fulfillment: 'delivery' | 'pickup' | 'both';

  @IsNumber({ maxDecimalPlaces: 1 }, { message: 'Bán kính giao không hợp lệ' })
  @Min(0.5, { message: 'Bán kính giao tối thiểu 0.5 km' })
  @Max(30, { message: 'Bán kính giao tối đa 30 km' })
  deliveryRadiusKm: number;

  @IsInt({ message: 'Phí giao phải là số nguyên' })
  @Min(0, { message: 'Phí giao không được âm' })
  @Max(200_000, { message: 'Phí giao tối đa 200.000đ' })
  deliveryFee: number;

  @IsInt({ message: 'Đơn tối thiểu phải là số nguyên' })
  @Min(0, { message: 'Đơn tối thiểu không được âm' })
  @Max(5_000_000, { message: 'Đơn tối thiểu quá lớn' })
  minOrder: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImageUrl?: string;
}

export class UpdateStoreDto extends PartialType(CreateStoreDto) {}

export class SetAcceptingDto {
  @IsBoolean()
  isAcceptingOrders: boolean;
}

export class ShiftDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsInt()
  @Min(0)
  @Max(1439)
  openMinute: number;

  @IsInt()
  @Min(0)
  @Max(1439)
  closeMinute: number;
}

export class SetHoursDto {
  @IsArray()
  @ArrayMaxSize(21, { message: 'Tối đa 3 ca mỗi ngày' })
  @ValidateNested({ each: true })
  @Type(() => ShiftDto)
  shifts: ShiftDto[];
}
