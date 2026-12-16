import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('trả về status ok', () => {
    const res = new HealthController().check();
    expect(res.status).toBe('ok');
    expect(res.timezone).toBe('Asia/Ho_Chi_Minh');
  });
});
