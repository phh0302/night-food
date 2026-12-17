'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMerchantStore } from './store-context';

const TABS = [
  { href: '/merchant', label: 'Tổng quan' },
  { href: '/merchant/menu', label: 'Menu' },
  { href: '/merchant/hours', label: 'Giờ mở cửa' },
  { href: '/merchant/store', label: 'Thông tin quán' },
];

export function MerchantNav() {
  const pathname = usePathname();
  const { store } = useMerchantStore();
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
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
