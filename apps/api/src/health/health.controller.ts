import { Controller, Get } from '@nestjs/common';
import { APP_TIMEZONE } from '@night-food/shared';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      timezone: APP_TIMEZONE,
      time: new Date().toISOString(),
    };
  }
}
