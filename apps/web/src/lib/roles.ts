import type { UserRole } from '@night-food/shared';

/** Trang chính của từng vai trò sau khi đăng nhập */
export const HOME_BY_ROLE: Record<UserRole, string> = {
  customer: '/',
  merchant: '/merchant/orders', // chưa có quán thì tự chuyển sang trang tạo quán
  admin: '/admin',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  customer: 'Khách',
  merchant: 'Chủ quán',
  admin: 'Quản trị',
};

/** Chỉ cho redirect tới đường dẫn nội bộ, tránh open redirect (?next=https://web-la.com) */
export function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}
