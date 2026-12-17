import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, MaxLength, MinLength } from 'class-validator';

/** Tự đăng ký chỉ được làm khách hoặc chủ quán. Admin tạo bằng seed. */
export const SELF_REGISTER_ROLES = ['customer', 'merchant'] as const;

export class RegisterDto {
  @IsString()
  @Length(9, 15, { message: 'Số điện thoại không hợp lệ' })
  phone: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100, { message: 'Tên phải từ 2 đến 100 ký tự' })
  name: string;

  @IsString()
  @MinLength(6, { message: 'Mật khẩu cần ít nhất 6 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  password: string;

  @IsIn(SELF_REGISTER_ROLES, { message: 'Vai trò không hợp lệ' })
  role: (typeof SELF_REGISTER_ROLES)[number];
}
