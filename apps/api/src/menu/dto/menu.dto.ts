import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trim } from '../../stores/dto/store.dto';

const MAX_PRICE = 10_000_000;

// ---------- Danh mục ----------

export class CreateCategoryDto {
  @trim()
  @IsString()
  @Length(1, 80, { message: 'Tên danh mục từ 1 đến 80 ký tự' })
  name: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

// ---------- Tuỳ chọn món ----------

export class OptionDto {
  @trim()
  @IsString()
  @Length(1, 80, { message: 'Tên lựa chọn từ 1 đến 80 ký tự' })
  name: string;

  @IsInt({ message: 'Giá thêm phải là số nguyên' })
  @Min(0, { message: 'Giá thêm không được âm' })
  @Max(MAX_PRICE)
  extraPrice: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class OptionGroupDto {
  @trim()
  @IsString()
  @Length(1, 80, { message: 'Tên nhóm tuỳ chọn từ 1 đến 80 ký tự' })
  name: string;

  @IsInt()
  @Min(0)
  @Max(20)
  minSelect: number;

  @IsInt()
  @Min(1)
  @Max(20)
  maxSelect: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'Mỗi nhóm tuỳ chọn cần ít nhất 1 lựa chọn' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options: OptionDto[];
}

// ---------- Món ----------

export class CreateMenuItemDto {
  @trim()
  @IsString()
  @Length(1, 120, { message: 'Tên món từ 1 đến 120 ký tự' })
  name: string;

  @trim()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  description?: string;

  @IsInt({ message: 'Giá phải là số nguyên' })
  @Min(0, { message: 'Giá không được âm' })
  @Max(MAX_PRICE, { message: 'Giá quá lớn' })
  price: number;

  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  /** Đường dẫn ảnh trả về từ POST /merchant/uploads */
  @IsOptional()
  @IsString()
  @Matches(/^\/uploads\/[\w-]+\.(jpg|png|webp)$/, { message: 'Ảnh không hợp lệ' })
  imageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10, { message: 'Tối đa 10 nhóm tuỳ chọn mỗi món' })
  @ValidateNested({ each: true })
  @Type(() => OptionGroupDto)
  optionGroups?: OptionGroupDto[];
}

/** Gửi optionGroups thì thay toàn bộ nhóm tuỳ chọn; không gửi thì giữ nguyên */
export class UpdateMenuItemDto extends PartialType(CreateMenuItemDto) {}

export class SetAvailabilityDto {
  @IsBoolean()
  isAvailable: boolean;
}
