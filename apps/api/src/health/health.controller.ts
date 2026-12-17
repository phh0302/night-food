import { Controller, Get } from '@nestjs/common';
import { APP_TIMEZONE } from '@night-food/shared';
import { sql } from 'drizzle-orm';
import { Public } from '../auth/decorators/public.decorator';
import { InjectDb, type Database } from '../db/database.module';

@Public()
@Controller('health')
export class HealthController {
  constructor(@InjectDb() private readonly db: Database) {}

  @Get()
  async check() {
    let database: 'ok' | 'down' = 'ok';
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      database = 'down';
    }
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      database,
      timezone: APP_TIMEZONE,
      time: new Date().toISOString(),
    };
  }
}
