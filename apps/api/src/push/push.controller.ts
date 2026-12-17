import { Body, Controller, Delete, Get, HttpCode, Post, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsString, IsUrl, MaxLength, ValidateNested } from 'class-validator';
import type { Request } from 'express';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { PushService } from './push.service';

class KeysDto {
  @IsString()
  @MaxLength(200)
  p256dh: string;

  @IsString()
  @MaxLength(100)
  auth: string;
}

class SubscribeDto {
  @IsUrl({ protocols: ['https'], require_tld: true })
  @MaxLength(1000)
  endpoint: string;

  @ValidateNested()
  @Type(() => KeysDto)
  keys: KeysDto;
}

class UnsubscribeDto {
  @IsString()
  @MaxLength(1000)
  endpoint: string;
}

@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  /** Trình duyệt cần public key để đăng ký; null nghĩa là server chưa bật thông báo đẩy */
  @Public()
  @Get('public-key')
  publicKey() {
    return { publicKey: this.push.publicKey };
  }

  @HttpCode(204)
  @Post('subscribe')
  async subscribe(@CurrentUser() u: AuthUser, @Body() dto: SubscribeDto, @Req() req: Request) {
    await this.push.subscribe(u.id, dto, req.get('user-agent'));
  }

  @HttpCode(204)
  @Delete('subscribe')
  async unsubscribe(@CurrentUser() u: AuthUser, @Body() dto: UnsubscribeDto) {
    await this.push.unsubscribe(u.id, dto.endpoint);
  }
}
