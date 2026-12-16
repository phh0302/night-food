import { canTransition } from '@night-food/shared';

describe('canTransition (luồng trạng thái đơn)', () => {
  it('quán được nhận đơn PENDING', () => {
    expect(canTransition('PENDING', 'ACCEPTED', 'merchant', 'delivery')).toBe(true);
  });
  it('khách không được tự nhận đơn', () => {
    expect(canTransition('PENDING', 'ACCEPTED', 'customer', 'delivery')).toBe(false);
  });
  it('khách chỉ huỷ được khi còn PENDING', () => {
    expect(canTransition('PENDING', 'CANCELLED', 'customer', 'pickup')).toBe(true);
    expect(canTransition('ACCEPTED', 'CANCELLED', 'customer', 'pickup')).toBe(false);
  });
  it('chỉ hệ thống được chuyển EXPIRED', () => {
    expect(canTransition('PENDING', 'EXPIRED', 'system', 'pickup')).toBe(true);
    expect(canTransition('PENDING', 'EXPIRED', 'merchant', 'pickup')).toBe(false);
  });
  it('đơn tự lấy đi READY, đơn giao đi DELIVERING', () => {
    expect(canTransition('PREPARING', 'READY', 'merchant', 'pickup')).toBe(true);
    expect(canTransition('PREPARING', 'READY', 'merchant', 'delivery')).toBe(false);
    expect(canTransition('PREPARING', 'DELIVERING', 'merchant', 'delivery')).toBe(true);
    expect(canTransition('PREPARING', 'DELIVERING', 'merchant', 'pickup')).toBe(false);
  });
  it('đơn đã kết thúc không đổi được nữa', () => {
    expect(canTransition('COMPLETED', 'PENDING', 'admin', 'pickup')).toBe(false);
  });
});
