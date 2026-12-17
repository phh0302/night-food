'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { HOME_BY_ROLE, ROLE_LABEL } from '@/lib/roles';

export function WelcomeCard() {
  const { status, user } = useAuth();

  if (status === 'loading') return <div className="bg-night-900 h-24 animate-pulse rounded-2xl" />;

  if (status === 'guest' || !user) {
    return (
      <section className="bg-night-900 rounded-2xl p-5">
        <p className="text-slate-300">Đăng nhập để đặt món và theo dõi đơn hàng.</p>
        <div className="mt-4 flex gap-3">
          <Link
            href="/login"
            className="bg-lantern-500 text-night-950 rounded-xl px-4 py-2.5 font-semibold"
          >
            Đăng nhập
          </Link>
          <Link href="/register" className="rounded-xl border border-white/10 px-4 py-2.5">
            Tạo tài khoản
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-night-900 rounded-2xl p-5">
      <p className="text-slate-300">
        Xin chào <strong className="text-white">{user.name}</strong> ({ROLE_LABEL[user.role]}).
      </p>
      {user.role !== 'customer' && (
        <Link href={HOME_BY_ROLE[user.role]} className="text-lantern-400 mt-3 inline-block">
          Vào trang quản lý →
        </Link>
      )}
      {user.role === 'customer' && (
        <Link href="/orders" className="text-lantern-400 mt-2 inline-block text-sm">
          Xem đơn hàng của tôi →
        </Link>
      )}
    </section>
  );
}
