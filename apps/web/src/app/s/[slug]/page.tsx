import { DAY_LABEL_VI, formatVnd, localDayMinute } from '@night-food/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StoreMenu } from '@/components/store/store-menu';
import { SERVER_API_URL } from '@/lib/server-api';
import { describeToday } from '@/lib/hours';
import type { PublicStoreDetail } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function getStore(slug: string): Promise<PublicStoreDetail | null> {
  const res = await fetch(`${SERVER_API_URL}/stores/${encodeURIComponent(slug)}`, {
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Không tải được quán (${res.status})`);
  return (await res.json()) as PublicStoreDetail;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const store = await getStore((await params).slug);
  return store
    ? { title: store.name, description: store.description ?? `Đặt món từ ${store.name}` }
    : { title: 'Không tìm thấy quán' };
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await getStore((await params).slug);
  if (!store) notFound();

  const today = localDayMinute(new Date()).dayOfWeek;

  return (
    <main className="mx-auto max-w-2xl px-4 pb-6">
      <Link href="/" className="inline-block py-3 text-sm text-slate-400">
        ← Tất cả quán
      </Link>

      <header className="bg-night-900 rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{store.name}</h1>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
              store.isOpenNow ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700 text-slate-300'
            }`}
          >
            {store.isOpenNow ? 'Đang mở' : store.isAcceptingOrders ? 'Đã đóng' : 'Tạm ngưng'}
          </span>
        </div>
        {store.description && <p className="mt-1 text-slate-400">{store.description}</p>}
        <p className="mt-3 text-sm text-slate-300">📍 {store.address}</p>
        <p className="mt-1 text-sm text-slate-300">
          🕒 Hôm nay ({DAY_LABEL_VI[today]}): {describeToday(store.hours, ' (đến sáng hôm sau)')}
        </p>
        <p className="mt-1 text-sm text-slate-300">
          🛵{' '}
          {store.fulfillment === 'pickup'
            ? 'Chỉ tự đến lấy'
            : `Giao trong ${store.deliveryRadiusKm} km, phí ${formatVnd(store.deliveryFee)}`}
          {store.fulfillment === 'both' && ' · có tự đến lấy'}
          {store.minOrder > 0 && ` · đơn tối thiểu ${formatVnd(store.minOrder)}`}
        </p>
        {!store.isOpenNow && (
          <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            Quán chưa nhận đơn lúc này. Bạn vẫn xem menu và cho vào giỏ được, đặt khi quán mở nhé.
          </p>
        )}
      </header>

      <StoreMenu store={store} />
    </main>
  );
}
