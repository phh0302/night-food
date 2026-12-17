'use client';

import {
  FINAL_ORDER_STATUSES,
  ORDER_STATUS_LABEL_VI,
  formatVnd,
  type OrderStatus,
} from '@night-food/shared';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { StatusBadge } from '@/components/orders/status-badge';
import { Card, ConfirmDeleteButton, FormError, Spinner } from '@/components/ui';
import { postJson } from '@/lib/api';
import type { OrderDetail } from '@/lib/types';
import { useRealtime } from '@/lib/socket';
import { useApiData } from '@/lib/use-api';
import { PushToggle } from '@/components/push-toggle';

// Đã có realtime; hỏi lại định kỳ chỉ để phòng khi mất kết nối socket
const POLL_MS = 30_000;
const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

function steps(o: OrderDetail): OrderStatus[] {
  return [
    'PENDING',
    'ACCEPTED',
    'PREPARING',
    o.fulfillment === 'delivery' ? 'DELIVERING' : 'READY',
    'COMPLETED',
  ];
}

const FAIL_TEXT: Partial<Record<OrderStatus, string>> = {
  REJECTED: 'Quán đã từ chối đơn này.',
  CANCELLED: 'Đơn đã bị huỷ.',
  EXPIRED: 'Quán không phản hồi kịp nên đơn đã tự huỷ.',
};

function Progress({ order }: { order: OrderDetail }) {
  const fail = FAIL_TEXT[order.status];
  if (fail) {
    return (
      <p className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
        {fail}
        {order.cancelReason && (
          <span className="block text-rose-300/80">Lý do: {order.cancelReason}</span>
        )}
      </p>
    );
  }
  const list = steps(order);
  const current = list.indexOf(order.status);
  const at = (s: OrderStatus) => order.statusLogs.find((l) => l.toStatus === s)?.createdAt;
  return (
    <ol className="flex flex-col gap-3">
      {list.map((s, i) => {
        const done = i <= current;
        const time = at(s);
        return (
          <li key={s} className="flex items-center gap-3">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                done ? 'bg-emerald-500 text-night-950' : 'bg-night-800 text-slate-500'
              } ${i === current ? 'ring-2 ring-emerald-300/50' : ''}`}
            >
              {done ? '✓' : i + 1}
            </span>
            <span className={done ? '' : 'text-slate-500'}>{ORDER_STATUS_LABEL_VI[s]}</span>
            {time && (
              <span className="ml-auto text-xs text-slate-500">
                {timeFmt.format(new Date(time))}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const justPlaced = useSearchParams().get('moi') === '1';
  const { data: order, setData, error, loading, reload } = useApiData<OrderDetail>(`/orders/${id}`);
  const [actionError, setActionError] = useState<string | null>(null);

  // Quán đổi trạng thái → server đẩy xuống ngay, tải lại đơn
  useRealtime({
    onOrderUpdated: (o) => (o as { id: string }).id === id && void reload(),
    onReady: () => void reload(),
  });

  const isFinal = order ? FINAL_ORDER_STATUSES.includes(order.status) : true;
  useEffect(() => {
    if (isFinal) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [isFinal, reload]);

  if (loading && !order) return <Spinner />;
  if (!order) return <FormError message={error} />;

  async function cancel() {
    setActionError(null);
    try {
      setData(await postJson<OrderDetail>(`/orders/${id}/cancel`, {}));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không huỷ được');
      void reload();
    }
  }

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
      {justPlaced && order.status === 'PENDING' && (
        <p role="status" className="rounded-xl bg-emerald-500/10 px-4 py-3 text-emerald-200">
          🎉 Đặt đơn thành công! Đang chờ quán xác nhận.
        </p>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Đơn {order.code}</h1>
          <p className="text-sm text-slate-400">{dateTimeFmt.format(new Date(order.createdAt))}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <Card className="flex flex-col gap-4">
        <Progress order={order} />
        {!isFinal && <PushToggle label="Báo cho tôi khi đơn có cập nhật" quiet />}
      </Card>

      <Card className="flex flex-col gap-1 text-sm">
        <Link href={`/s/${order.store.slug}`} className="text-base font-semibold">
          {order.store.name}
        </Link>
        <p className="text-slate-400">{order.store.address}</p>
        <a href={`tel:${order.store.phone}`} className="text-lantern-400 mt-1 w-fit">
          📞 Gọi quán {order.store.phone}
        </a>
      </Card>

      <Card className="flex flex-col gap-1 text-sm">
        <p className="font-semibold">
          {order.fulfillment === 'delivery' ? '🛵 Giao tận nơi' : '🏃 Tự đến lấy'}
        </p>
        <p>
          {order.customerName} · {order.customerPhone}
        </p>
        {order.deliveryAddress && <p className="text-slate-400">{order.deliveryAddress}</p>}
        {order.note && <p className="text-slate-400">Ghi chú: {order.note}</p>}
      </Card>

      <Card className="text-sm">
        <ul className="flex flex-col gap-3">
          {order.items.map((it) => (
            <li key={it.id} className="flex justify-between gap-3">
              <div>
                <p>
                  <span className="text-slate-400">{it.quantity}×</span> {it.nameSnapshot}
                </p>
                {it.optionsSnapshot.length > 0 && (
                  <p className="text-xs text-slate-500">
                    {it.optionsSnapshot.map((o) => o.option).join(', ')}
                  </p>
                )}
              </div>
              <span>{formatVnd(it.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-1 border-t border-white/5 pt-3">
          <div className="flex justify-between text-slate-400">
            <span>Tạm tính</span>
            <span>{formatVnd(order.subtotal)}</span>
          </div>
          {order.fulfillment === 'delivery' && (
            <div className="flex justify-between text-slate-400">
              <span>Phí giao</span>
              <span>{formatVnd(order.deliveryFee)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <span>Tổng · tiền mặt</span>
            <span>{formatVnd(order.total)}</span>
          </div>
        </div>
      </Card>

      <FormError message={actionError} />

      {order.status === 'PENDING' && (
        <div className="flex justify-center">
          <ConfirmDeleteButton
            label="Huỷ đơn"
            confirmLabel="Chắc chắn huỷ đơn?"
            onConfirm={cancel}
          />
        </div>
      )}

      <Link href="/orders" className="text-center text-sm text-slate-400">
        ← Tất cả đơn hàng
      </Link>
    </main>
  );
}
