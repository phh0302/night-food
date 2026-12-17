'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Field, FormError } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { HOME_BY_ROLE } from '@/lib/roles';
import { useRedirectIfAuthed } from '@/lib/use-redirect-if-authed';
import {
  loginSchema,
  clearFieldErrorOnInput,
  toFieldErrors,
  type FieldErrors,
} from '@/lib/validation';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const { next } = useRedirectIfAuthed();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(toFieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const user = await login(parsed.data.phone, parsed.data.password);
      router.replace(next ?? HOME_BY_ROLE[user.role]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Đăng nhập</h1>
      <p className="mt-1 text-slate-400">Chào mừng quay lại, cú đêm 🦉</p>

      <form
        onSubmit={onSubmit}
        onInput={clearFieldErrorOnInput(setErrors)}
        noValidate
        className="mt-8 flex flex-col gap-4"
      >
        <FormError message={formError} />
        <Field
          id="phone"
          name="phone"
          label="Số điện thoại"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0912 345 678"
          error={errors.phone}
        />
        <Field
          id="password"
          name="password"
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          error={errors.password}
        />
        <Button type="submit" loading={loading} className="mt-2">
          Đăng nhập
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-400">
        Chưa có tài khoản?{' '}
        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
          className="text-lantern-400 font-medium"
        >
          Đăng ký
        </Link>
      </p>
    </>
  );
}
