'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from './auth';
import { HOME_BY_ROLE, safeNext } from './roles';

/** Đã đăng nhập mà vào /login, /register thì đưa về trang phù hợp. */
export function useRedirectIfAuthed() {
  const { status, user } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));

  useEffect(() => {
    if (status === 'authenticated' && user) router.replace(next ?? HOME_BY_ROLE[user.role]);
  }, [status, user, next, router]);

  return { next };
}
