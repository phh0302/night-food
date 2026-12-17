'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { HOME_BY_ROLE, ROLE_LABEL } from '@/lib/roles';

function CartLink() {
  const { count, hydrated } = useCart();
  if (!hydrated || count === 0) return null;
  return (
    <Link
      href="/cart"
      aria-label={`Giỏ hàng, ${count} món`}
      className="relative rounded-lg px-2 py-2 text-lg"
    >
      🛒
      <span className="bg-lantern-500 text-night-950 absolute -top-0.5 -right-0.5 min-w-5 rounded-full px-1 text-center text-xs font-bold">
        {count}
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { status, user, logout } = useAuth();
  const router = useRouter();

  return (
    <header className="bg-night-950/80 sticky top-0 z-10 border-b border-white/5 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link
          href={user ? HOME_BY_ROLE[user.role] : '/'}
          className="text-lantern-400 font-bold tracking-wide"
        >
          🌙 Night Food
        </Link>

        {status === 'loading' && <span className="h-4 w-24 animate-pulse rounded bg-white/10" />}

        {status === 'guest' && (
          <nav className="flex items-center gap-2 text-sm">
            <CartLink />
            <Link href="/login" className="rounded-lg px-3 py-2 text-slate-300 hover:text-white">
              Đăng nhập
            </Link>
            <Link
              href="/register"
              className="bg-lantern-500 text-night-950 rounded-lg px-3 py-2 font-semibold"
            >
              Đăng ký
            </Link>
          </nav>
        )}

        {status === 'authenticated' && user && (
          <div className="flex items-center gap-2 text-sm">
            {user.role === 'customer' && (
              <>
                <CartLink />
                <Link
                  href="/orders"
                  className="rounded-lg px-2 py-2 text-slate-300 hover:text-white"
                >
                  Đơn hàng
                </Link>
              </>
            )}
            <span className="hidden text-slate-300 sm:inline">
              {user.name}{' '}
              <span className="bg-night-800 ml-1 rounded px-2 py-0.5 text-xs text-slate-400">
                {ROLE_LABEL[user.role]}
              </span>
            </span>
            <button
              onClick={async () => {
                await logout();
                router.replace('/');
              }}
              className="rounded-lg border border-white/10 px-3 py-2 text-slate-300 hover:text-white"
            >
              Đăng xuất
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
