'use client';

import type { UserRole } from '@night-food/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { HOME_BY_ROLE } from '@/lib/roles';
import { Spinner } from './ui';

/**
 * Bảo vệ trang theo vai trò (phía giao diện).
 * Chưa đăng nhập → /login?next=...; vừa đăng xuất → trang chủ; sai vai trò → về trang chính của vai trò đó.
 * Lưu ý: bảo mật thật nằm ở API (guard), phần này chỉ để điều hướng cho đúng.
 */
export function RequireRole({ role, children }: { role: UserRole; children: React.ReactNode }) {
  const { status, user, loggedOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'guest') {
      router.replace(loggedOut ? '/' : `/login?next=${encodeURIComponent(pathname)}`);
    } else if (status === 'authenticated' && user && user.role !== role) {
      router.replace(HOME_BY_ROLE[user.role]);
    }
  }, [status, user, loggedOut, role, router, pathname]);

  if (status !== 'authenticated' || user?.role !== role) return <Spinner />;
  return <>{children}</>;
}
