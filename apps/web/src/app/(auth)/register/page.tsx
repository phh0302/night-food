'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Field, FormError } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { HOME_BY_ROLE } from '@/lib/roles';
import { useRedirectIfAuthed } from '@/lib/use-redirect-if-authed';
import {
  registerSchema,
  clearFieldErrorOnInput,
  toFieldErrors,
  type FieldErrors,
} from '@/lib/validation';

const ROLE_CHOICES = [
  { value: 'customer', title: 'Tôi muốn đặt món', hint: 'Tài khoản khách' },
  { value: 'merchant', title: 'Tôi có quán ăn', hint: 'Tài khoản chủ quán' },
] as const;

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const { next } = useRedirectIfAuthed();
  const [role, setRole] = useState<'customer' | 'merchant'>('customer');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const parsed = registerSchema.safeParse({
      ...Object.fromEntries(new FormData(e.currentTarget)),
      role,
    });
    if (!parsed.success) return setErrors(toFieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const { confirmPassword: _, ...input } = parsed.data;
      const user = await register(input);
      router.replace(next ?? HOME_BY_ROLE[user.role]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Đăng ký thất bại');
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Tạo tài khoản</h1>
      <p className="mt-1 text-slate-400">Chỉ mất 30 giây.</p>

      <form
        onSubmit={onSubmit}
        onInput={clearFieldErrorOnInput(setErrors)}
        noValidate
        className="mt-8 flex flex-col gap-4"
      >
        <FormError message={formError} />

        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-1.5 text-sm font-medium text-slate-300">Bạn là</legend>
          {ROLE_CHOICES.map((c) => (
            <label
              key={c.value}
              className={`cursor-pointer rounded-xl border p-3 transition ${
                role === c.value
                  ? 'border-lantern-400 bg-lantern-500/10'
                  : 'bg-night-800 border-white/10'
              }`}
            >
              <input
                type="radio"
                name="role"
                value={c.value}
                checked={role === c.value}
                onChange={() => setRole(c.value)}
                className="sr-only"
              />
              <span className="block text-sm font-semibold">{c.title}</span>
              <span className="block text-xs text-slate-400">{c.hint}</span>
            </label>
          ))}
        </fieldset>

        <Field
          id="name"
          name="name"
          label={role === 'merchant' ? 'Tên chủ quán' : 'Họ tên'}
          autoComplete="name"
          error={errors.name}
        />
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
          autoComplete="new-password"
          error={errors.password}
        />
        <Field
          id="confirmPassword"
          name="confirmPassword"
          label="Nhập lại mật khẩu"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword}
        />
        <Button type="submit" loading={loading} className="mt-2">
          Đăng ký
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-400">
        Đã có tài khoản?{' '}
        <Link href="/login" className="text-lantern-400 font-medium">
          Đăng nhập
        </Link>
      </p>
    </>
  );
}
