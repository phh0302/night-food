'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMerchantOrders } from './orders-context';
import { useMerchantStore } from './store-context';

const TABS = [
  { href: '/merchant/orders', label: 'Đơn hàng' },
  { href: '/merchant', label: 'Tổng quan' },
  { href: '/merchant/menu', label: 'Menu' },
  { href: '/merchant/hours', label: 'Giờ mở cửa' },
  { href: '/merchant/store', label: 'Thông tin quán' },
];

export function MerchantNav() {
  const pathname = usePathname();
  const { store } = useMerchantStore();
  const { pendingCount } = useMerchantOrders();
  if (!store) return null;

  return (
    <nav className="bg-night-950 sticky top-14 z-10 border-b border-white/5">
      <div className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-3">
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? 'page' : undefined}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm whitespace-nowrap ${
                active
                  ? 'border-lantern-400 text-lantern-400 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
              {t.href === '/merchant/orders' && pendingCount > 0 && (
                <span className="ml-1.5 animate-pulse rounded-full bg-rose-500 px-1.5 py-0.5 text-xs font-bold text-white">
                  {pendingCount}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
