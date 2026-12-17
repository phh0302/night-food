/**
 * Chuẩn hoá số điện thoại Việt Nam về dạng 0xxxxxxxxx.
 * Chấp nhận: 0912345678, +84912345678, 84912345678, có dấu cách/chấm/gạch.
 * Trả về null nếu không hợp lệ.
 */
export function normalizeVnPhone(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, '');
  let local = digits;
  if (local.startsWith('+84')) local = '0' + local.slice(3);
  else if (local.startsWith('84') && local.length === 11) local = '0' + local.slice(2);
  return /^0(3|5|7|8|9)\d{8}$/.test(local) ? local : null;
}
