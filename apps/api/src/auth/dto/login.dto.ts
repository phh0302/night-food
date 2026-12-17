import { IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @MinLength(9)
  @MaxLength(15)
  phone: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}
