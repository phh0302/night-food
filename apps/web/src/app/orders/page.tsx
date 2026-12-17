'use client';

import { formatVnd } from '@night-food/shared';
import Link from 'next/link';
import { StatusBadge } from '@/components/orders/status-badge';
import { Card, FormError, Spinner } from '@/components/ui';
import type { OrderSummary } from '@/lib/types';
import { useApiData } from '@/lib/use-api';

const timeFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export default function OrdersPage() {
  const { data, error, loading } = useApiData<OrderSummary[]>('/orders/me');

  if (loading && !data) return <Spinner />;
  if (!data) return <FormError message={error} />;

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-3 px-4 py-6">
      <h1 className="text-2xl font-bold">Đơn hàng của tôi</h1>
      {data.length === 0 && (
        <Card className="text-center text-slate-400">
          Bạn chưa đặt đơn nào.{' '}
          <Link href="/" className="text-lantern-400">
            Chọn quán ngay
          </Link>
        </Card>
      )}
      {data.map((o) => (
        <Link key={o.id} href={`/orders/${o.id}`} className="bg-night-900 block rounded-2xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{o.store.name}</p>
              <p className="text-xs text-slate-500">
                {o.code} · {timeFmt.format(new Date(o.createdAt))}
              </p>
            </div>
            <StatusBadge status={o.status} />
          </div>
          <p className="mt-2 line-clamp-1 text-sm text-slate-400">{o.summary}</p>
          <p className="mt-1 text-sm font-semibold">{formatVnd(o.total)}</p>
        </Link>
      ))}
    </main>
  );
}
