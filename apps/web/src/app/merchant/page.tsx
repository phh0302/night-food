'use client';

import { DAY_LABEL_VI, isOvernight, localDayMinute, minuteToTime } from '@night-food/shared';
import Link from 'next/link';
import { useState } from 'react';
import { StoreForm } from '@/components/merchant/store-form';
import { useMerchantOrders } from '@/components/merchant/orders-context';
import { useMerchantStore } from '@/components/merchant/store-context';
import { Card, FormError, Toggle } from '@/components/ui';
import { patchJson } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { MenuData, MerchantStore } from '@/lib/types';
import { useApiData } from '@/lib/use-api';

const STATUS_BANNER = {
  pending: {
    cls: 'bg-amber-500/10 text-amber-200 border-amber-500/30',
    text: 'Quán đang chờ admin duyệt. Trong lúc chờ, bạn cứ hoàn thiện menu và giờ mở cửa.',
  },
  approved: {
    cls: 'bg-emerald-500/10 text-emerald-200 border-emerald-500/30',
    text: 'Quán đã được duyệt và đang hiển thị với khách.',
  },
  suspended: {
    cls: 'bg-rose-500/10 text-rose-200 border-rose-500/30',
    text: 'Quán đang bị tạm khoá và không hiển thị với khách. Liên hệ admin để biết lý do.',
  },
} as const;

function Overview({ store }: { store: MerchantStore }) {
  const { setStore } = useMerchantStore();
  const { orders, pendingCount } = useMerchantOrders();
  const { data: menu } = useApiData<MenuData>('/merchant/menu');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const banner = STATUS_BANNER[store.status];

  async function toggleAccepting(value: boolean) {
    setSaving(true);
    setError(null);
    try {
      setStore(
        await patchJson<MerchantStore>('/merchant/store/accepting', { isAcceptingOrders: value }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được');
    } finally {
      setSaving(false);
    }
  }

  const today = localDayMinute(new Date()).dayOfWeek;
  const todayShifts = store.hours.filter((h) => h.dayOfWeek === today);
  const itemCount = menu?.items.length ?? 0;
  const availableCount = menu?.items.filter((i) => i.isAvailable).length ?? 0;

  const checklist = [
    { done: store.hours.length > 0, text: 'Cài giờ mở cửa', href: '/merchant/hours' },
    { done: itemCount > 0, text: 'Thêm món vào menu', href: '/merchant/menu' },
    { done: store.status === 'approved', text: 'Được admin duyệt', href: null },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{store.name}</h1>
        <p className="text-sm text-slate-400">{store.address}</p>
      </div>

      <p className={`rounded-xl border px-4 py-3 text-sm ${banner.cls}`}>{banner.text}</p>

      {orders.length > 0 && (
        <Link
          href="/merchant/orders"
          className={`flex items-center justify-between rounded-2xl px-5 py-4 font-semibold ${
            pendingCount ? 'animate-pulse bg-rose-500 text-white' : 'bg-night-900'
          }`}
        >
          <span>
            {pendingCount
              ? `🔔 ${pendingCount} đơn mới đang chờ`
              : `${orders.length} đơn đang xử lý`}
          </span>
          <span>Xem →</span>
        </Link>
      )}
      <FormError message={error} />

      <Card className="flex items-center justify-between gap-4">
        <div>
          <p className="font-semibold">
            {store.isAcceptingOrders ? 'Đang nhận đơn' : 'Đã tạm ngưng nhận đơn'}
          </p>
          <p className="text-sm text-slate-400">
            {store.isOpenNow
              ? '🟢 Khách đang thấy quán mở cửa'
              : store.isAcceptingOrders
                ? '⚪ Ngoài giờ mở cửa hoặc chưa được duyệt'
                : 'Tắt khi hết nguyên liệu hoặc quá đông'}
          </p>
        </div>
        <Toggle
          checked={store.isAcceptingOrders}
          onChange={toggleAccepting}
          disabled={saving}
          label="Nhận đơn"
        />
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <p className="text-sm text-slate-400">Hôm nay ({DAY_LABEL_VI[today]})</p>
          <p className="mt-1 font-semibold">
            {todayShifts.length
              ? todayShifts
                  .map(
                    (s) =>
                      `${minuteToTime(s.openMinute)}–${minuteToTime(s.closeMinute)}${isOvernight(s) ? ' (+1)' : ''}`,
                  )
                  .join(', ')
              : 'Nghỉ'}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-400">Món đang bán</p>
          <p className="mt-1 font-semibold">{menu ? `${availableCount} / ${itemCount}` : '…'}</p>
        </Card>
      </div>

      {checklist.some((c) => !c.done) && (
        <Card>
          <h2 className="font-semibold">Để quán sẵn sàng nhận khách</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {checklist.map((c) => (
              <li key={c.text} className="flex items-center gap-2">
                <span className={c.done ? 'text-emerald-400' : 'text-slate-500'}>
                  {c.done ? '✓' : '○'}
                </span>
                {c.href && !c.done ? (
                  <Link
                    href={c.href}
                    className="text-lantern-400 underline-offset-2 hover:underline"
                  >
                    {c.text}
                  </Link>
                ) : (
                  <span className={c.done ? 'text-slate-400 line-through' : ''}>{c.text}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function MerchantHome() {
  const { store, setStore } = useMerchantStore();
  const { user } = useAuth();

  if (store) return <Overview store={store} />;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-bold">Chào {user?.name}, tạo quán của bạn</h1>
      <p className="mt-1 mb-6 text-slate-400">
        Điền thông tin cơ bản. Sau khi tạo, bạn thêm menu và giờ mở cửa, rồi chờ admin duyệt.
      </p>
      <StoreForm store={null} onSaved={setStore} />
    </div>
  );
}
