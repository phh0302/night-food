'use client';

import { formatVnd, type OrderStatus } from '@night-food/shared';
import { useEffect, useState } from 'react';
import { useMerchantOrders } from '@/components/merchant/orders-context';
import { RequireStore } from '@/components/merchant/require-store';
import { PushToggle } from '@/components/push-toggle';
import { Button, Card, FormError, GhostButton, Spinner } from '@/components/ui';
import type { MerchantOrder } from '@/lib/types';
import { useApiData } from '@/lib/use-api';

const REJECT_REASONS = ['Hết món', 'Quán đang quá tải', 'Ngoài vùng giao', 'Sắp đóng cửa'];
const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' });

/** Bước tiếp theo của đơn: nhãn nút + trạng thái đích */
function nextStep(o: MerchantOrder): { to: OrderStatus; label: string } | null {
  switch (o.status) {
    case 'ACCEPTED':
      return { to: 'PREPARING', label: '👨‍🍳 Bắt đầu làm' };
    case 'PREPARING':
      return o.fulfillment === 'delivery'
        ? { to: 'DELIVERING', label: '🛵 Đem đi giao' }
        : { to: 'READY', label: '✅ Món xong, báo khách tới lấy' };
    case 'READY':
    case 'DELIVERING':
      return { to: 'COMPLETED', label: `💵 Hoàn thành · đã thu ${formatVnd(o.total)}` };
    default:
      return null;
  }
}

/** Đồng hồ đếm ngược tới lúc đơn tự huỷ */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  return (
    <span
      className={`rounded-full px-2.5 py-1 font-mono text-xs font-semibold ${
        left <= 60 ? 'animate-pulse bg-rose-500/20 text-rose-200' : 'bg-amber-500/15 text-amber-200'
      }`}
      title="Thời gian còn lại trước khi đơn tự huỷ"
    >
      ⏱ {mm}:{ss}
    </span>
  );
}

function OrderCard({ order }: { order: MerchantOrder }) {
  const { setStatus } = useMerchantOrders();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const step = nextStep(order);
  const isNew = order.status === 'PENDING';

  async function act(to: OrderStatus, reason?: string) {
    setBusy(true);
    setError(null);
    try {
      await setStatus(order.id, to, reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được');
    } finally {
      // Thẻ đơn vẫn giữ nguyên sau khi đổi trạng thái nên phải mở khoá nút cho bước tiếp theo
      setBusy(false);
    }
  }

  return (
    <Card className={`flex flex-col gap-3 ${isNew ? 'ring-2 ring-amber-400/70' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-lg font-bold">{order.code}</p>
          <p className="text-xs text-slate-400">
            Đặt lúc {timeFmt.format(new Date(order.createdAt))} ·{' '}
            {order.fulfillment === 'delivery' ? '🛵 Giao tận nơi' : '🏃 Khách tự lấy'}
          </p>
        </div>
        {isNew && order.expiresAt && <Countdown until={order.expiresAt} />}
      </div>

      <ul className="flex flex-col gap-1">
        {order.items.map((it) => (
          <li key={it.id} className="flex gap-2">
            <span className="text-lantern-400 w-8 shrink-0 font-bold">{it.quantity}×</span>
            <span>
              {it.name}
              {it.options.length > 0 && (
                <span className="block text-sm text-slate-400">{it.options.join(', ')}</span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {order.note && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
          📝 {order.note}
        </p>
      )}

      <div className="flex flex-col gap-0.5 border-t border-white/5 pt-3 text-sm">
        <p>
          {order.customerName} ·{' '}
          <a href={`tel:${order.customerPhone}`} className="text-lantern-400">
            {order.customerPhone}
          </a>
        </p>
        {order.deliveryAddress && (
          <p className="text-slate-300">
            {order.deliveryAddress}
            {order.lat != null && order.lng != null && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${order.lat},${order.lng}`}
                target="_blank"
                rel="noreferrer"
                className="text-lantern-400 ml-2 whitespace-nowrap"
              >
                Chỉ đường ↗
              </a>
            )}
          </p>
        )}
        <p className="mt-1 font-semibold">
          Thu {formatVnd(order.total)}
          {order.deliveryFee > 0 && (
            <span className="font-normal text-slate-400">
              {' '}
              (gồm ship {formatVnd(order.deliveryFee)})
            </span>
          )}
        </p>
      </div>

      <FormError message={error} />

      {isNew && !rejecting && (
        <div className="grid grid-cols-3 gap-2">
          <GhostButton onClick={() => setRejecting(true)} disabled={busy} className="text-rose-300">
            Từ chối
          </GhostButton>
          <Button
            onClick={() => void act('ACCEPTED')}
            loading={busy}
            className="col-span-2 !bg-emerald-500 hover:!bg-emerald-400"
          >
            Nhận đơn
          </Button>
        </div>
      )}

      {isNew && rejecting && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-slate-300">Lý do từ chối (khách sẽ thấy):</p>
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((r) => (
              <GhostButton key={r} disabled={busy} onClick={() => void act('REJECTED', r)}>
                {r}
              </GhostButton>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRejecting(false)}
            className="text-sm text-slate-400"
          >
            ← Quay lại
          </button>
        </div>
      )}

      {step && (
        <Button onClick={() => void act(step.to)} loading={busy}>
          {step.label}
        </Button>
      )}
    </Card>
  );
}

const STATUS_LABEL: Partial<Record<OrderStatus, string>> = {
  COMPLETED: 'Hoàn thành',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Khách huỷ',
  EXPIRED: 'Quá hạn',
};

function History() {
  const { data, loading, reload } = useApiData<MerchantOrder[]>('/merchant/orders?scope=history');
  const { orders } = useMerchantOrders();
  // Có đơn vừa kết thúc thì tải lại lịch sử
  const activeIds = orders.map((o) => o.id).join();
  useEffect(() => {
    void reload();
  }, [activeIds, reload]);

  if (loading && !data) return <Spinner />;
  if (!data?.length) return <p className="text-sm text-slate-500">Chưa có đơn nào kết thúc.</p>;
  const revenue = data.filter((o) => o.status === 'COMPLETED').reduce((s, o) => s + o.total, 0);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-400">
        {data.length} đơn gần nhất · đã thu {formatVnd(revenue)}
      </p>
      <ul className="bg-night-900 divide-y divide-white/5 rounded-2xl px-4">
        {data.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-mono">{o.code}</p>
              <p className="truncate text-slate-500">
                {timeFmt.format(new Date(o.createdAt))} ·{' '}
                {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className={o.status === 'COMPLETED' ? '' : 'text-slate-500 line-through'}>
                {formatVnd(o.total)}
              </p>
              <p className="text-xs text-slate-500">{STATUS_LABEL[o.status]}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OrdersBoard() {
  const { orders, loading, error, connected, soundOn, enableSound, disableSound } =
    useMerchantOrders();
  const [tab, setTab] = useState<'active' | 'history'>('active');

  const groups = [
    { title: 'Đơn mới', items: orders.filter((o) => o.status === 'PENDING') },
    {
      title: 'Đang làm',
      items: orders.filter((o) => ['ACCEPTED', 'PREPARING'].includes(o.status)),
    },
    {
      title: 'Chờ giao / chờ khách lấy',
      items: orders.filter((o) => ['READY', 'DELIVERING'].includes(o.status)),
    },
  ].filter((g) => g.items.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Đơn hàng</h1>
          <p className="text-xs text-slate-500">
            {connected ? '🟢 Đang nhận đơn trực tiếp' : '🟠 Đang kết nối lại…'}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {soundOn ? (
            <GhostButton onClick={disableSound}>🔊 Chuông: bật</GhostButton>
          ) : (
            <Button onClick={enableSound} className="!py-2 text-sm">
              🔔 Bật chuông báo đơn
            </Button>
          )}
          <PushToggle label="Thông báo khi tắt màn hình" />
        </div>
      </div>

      {!soundOn && (
        <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Bấm <strong>Bật chuông</strong> để nghe tiếng khi có đơn mới. Giữ trang này mở trên máy ở
          quầy.
        </p>
      )}

      <div role="tablist" className="flex gap-2">
        {(
          [
            ['active', `Đang xử lý (${orders.length})`],
            ['history', 'Đã xong'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-2 text-sm ${
              tab === key
                ? 'bg-lantern-500 text-night-950 font-semibold'
                : 'bg-night-800 text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <FormError message={error} />

      {tab === 'history' ? (
        <History />
      ) : loading ? (
        <Spinner />
      ) : groups.length === 0 ? (
        <Card className="text-center text-slate-400">
          Chưa có đơn nào. Đơn mới sẽ tự hiện ở đây kèm tiếng chuông.
        </Card>
      ) : (
        groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-3">
            <h2 className="font-semibold text-slate-300">
              {g.title} ({g.items.length})
            </h2>
            {g.items.map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
          </section>
        ))
      )}
    </div>
  );
}

export default function MerchantOrdersPage() {
  return <RequireStore>{() => <OrdersBoard />}</RequireStore>;
}
