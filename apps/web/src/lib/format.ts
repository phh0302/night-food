const vnd = new Intl.NumberFormat('vi-VN');

/** 45000 → "45.000đ" */
export const formatVnd = (n: number) => `${vnd.format(n)}đ`;

/** Đọc số tiền người dùng gõ ("45.000", "45,000", "45000") → 45000; rỗng → 0 */
export function parseVnd(input: string): number {
  const digits = input.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}
