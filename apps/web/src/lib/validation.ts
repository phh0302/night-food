import { z } from 'zod';

/** Cùng quy tắc với API: 0xxxxxxxxx, +84xxxxxxxxx, cho phép dấu cách/chấm */
const VN_PHONE = /^(0|\+?84)(3|5|7|8|9)\d{8}$/;

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.\-()]/g, ''))
  .refine((v) => VN_PHONE.test(v), 'Số điện thoại không hợp lệ');

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Tên phải từ 2 ký tự').max(100, 'Tên tối đa 100 ký tự'),
    phone: phoneSchema,
    password: z.string().min(6, 'Mật khẩu cần ít nhất 6 ký tự').max(72, 'Mật khẩu tối đa 72 ký tự'),
    confirmPassword: z.string(),
    role: z.enum(['customer', 'merchant']),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại không khớp',
  });

export type FieldErrors = Partial<Record<string, string>>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= issue.message;
  }
  return out;
}

/**
 * Gắn vào <form onInput={...}>: sửa ô nào thì xoá lỗi của ô đó ngay,
 * không bắt người dùng bấm gửi lại mới thấy lỗi biến mất.
 */
export function clearFieldErrorOnInput(setErrors: (fn: (e: FieldErrors) => FieldErrors) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    const t = e.target as HTMLInputElement;
    const key = t.name || t.id;
    if (!key) return;
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
  };
}
