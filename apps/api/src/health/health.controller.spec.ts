import type { Database } from '../db/database.module';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('trả về ok khi database phản hồi', async () => {
    const db = { execute: jest.fn().mockResolvedValue([]) } as unknown as Database;
    const res = await new HealthController(db).check();
    expect(res).toMatchObject({ status: 'ok', database: 'ok', timezone: 'Asia/Ho_Chi_Minh' });
  });

  it('trả về degraded khi database lỗi', async () => {
    const db = { execute: jest.fn().mockRejectedValue(new Error('down')) } as unknown as Database;
    const res = await new HealthController(db).check();
    expect(res).toMatchObject({ status: 'degraded', database: 'down' });
  });
});
