'use client';

import { formatDistance, formatVnd } from '@night-food/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { LatLng } from '@/components/merchant/location-picker';
import { Button, Card, Field, FormError, GhostButton, Spinner, TextArea } from '@/components/ui';
import { api, imageSrc, postJson } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import type { OrderDetail, PublicStoreDetail, Quote } from '@/lib/types';
import { phoneSchema } from '@/lib/validation';

const LocationPicker = dynamic(() => import('@/components/merchant/location-picker'), {
  ssr: false,
  loading: () => <div className="bg-night-800 h-64 animate-pulse rounded-xl" />,
});

const LAST_DELIVERY_KEY = 'nf_last_delivery';
type Fulfillment = 'delivery' | 'pickup';

function loadLastDelivery(): { address: string; location: LatLng | null } {
  try {
    const raw = localStorage.getItem(LAST_DELIVERY_KEY);
    if (raw) return JSON.parse(raw) as { address: string; location: LatLng | null };
  } catch {
    /* bỏ qua */
  }
  return { address: '', location: null };
}

export default function CartPage() {
  const cart = useCart();
  const { status, user } = useAuth();
  const router = useRouter();

  const [store, setStore] = useState<PublicStoreDetail | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [fulfillment, setFulfillment] = useState<Fulfillment>('delivery');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [locating, setLocating] = useState(false);
  const placedRef = useRef(false);

  // Nhớ địa chỉ giao lần trước
  useEffect(() => {
    const last = loadLastDelivery();
    setAddress(last.address);
    setLocation(last.location);
  }, []);

  // Tải thông tin quán mới nhất (hình thức bán, vị trí…)
  useEffect(() => {
    if (!cart.store) return;
    api<PublicStoreDetail>(`/stores/${cart.store.slug}`)
      .then((s) => {
        setStore(s);
        if (s.fulfillment === 'pickup') setFulfillment('pickup');
        if (s.fulfillment === 'delivery') setFulfillment('delivery');
      })
      .catch((err: Error) => setStoreError(err.message));
  }, [cart.store]);

  // Hỏi server tính tiền mỗi khi giỏ / hình thức / vị trí thay đổi (chờ 350ms cho đỡ gọi liên tục)
  const quoteKey = JSON.stringify([
    cart.store?.id,
    fulfillment,
    location,
    cart.lines.map((l) => [l.menuItemId, l.quantity, l.optionIds]),
  ]);
  useEffect(() => {
    if (!cart.store || !cart.lines.length) return setQuote(null);
    let cancelled = false;
    setQuoting(true);
    const t = setTimeout(() => {
      postJson<Quote>('/orders/quote', {
        storeId: cart.store!.id,
        fulfillment,
        ...(fulfillment === 'delivery' && location ? location : {}),
        items: cart.lines.map((l) => ({
          menuItemId: l.menuItemId,
          quantity: l.quantity,
          optionIds: l.optionIds,
        })),
      })
        .then((q) => !cancelled && setQuote(q))
        .catch((err: Error) => !cancelled && setError(err.message))
        .finally(() => !cancelled && setQuoting(false));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [quoteKey]);

  function useMyLocation() {
    if (!navigator.geolocation) return setError('Trình duyệt không hỗ trợ định vị');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setError('Không lấy được vị trí, hãy bấm chọn trên bản đồ');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function placeOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (placedRef.current) return; // chặn bấm 2 lần
    setError(null);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const errs: Record<string, string> = {};
    if (f.customerName.trim().length < 2) errs.customerName = 'Vui lòng nhập tên người nhận';
    if (!phoneSchema.safeParse(f.customerPhone).success)
      errs.customerPhone = 'Số điện thoại không hợp lệ';
    if (fulfillment === 'delivery' && address.trim().length < 5)
      errs.address = 'Vui lòng nhập địa chỉ giao';
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    if (quote?.problems.length) return setError(quote.problems[0]);

    placedRef.current = true;
    setPlacing(true);
    try {
      const order = await postJson<OrderDetail>('/orders', {
        storeId: cart.store!.id,
        fulfillment,
        ...(fulfillment === 'delivery' ? { ...location, deliveryAddress: address.trim() } : {}),
        customerName: f.customerName.trim(),
        customerPhone: f.customerPhone,
        note: f.note.trim() || undefined,
        paymentMethod: 'cod',
        items: cart.lines.map((l) => ({
          menuItemId: l.menuItemId,
          quantity: l.quantity,
          optionIds: l.optionIds,
        })),
      });
      if (fulfillment === 'delivery') {
        try {
          localStorage.setItem(
            LAST_DELIVERY_KEY,
            JSON.stringify({ address: address.trim(), location }),
          );
        } catch {
          /* bỏ qua */
        }
      }
      cart.clear();
      router.replace(`/orders/${order.id}?moi=1`);
    } catch (err) {
      placedRef.current = false;
      setPlacing(false);
      setError(err instanceof Error ? err.message : 'Đặt đơn thất bại');
    }
  }

  if (!cart.hydrated) return <Spinner />;

  if (!cart.lines.length || !cart.store) {
    return (
      <main className="mx-auto max-w-md px-5 py-16 text-center">
        <p className="text-4xl">🛒</p>
        <h1 className="mt-3 text-xl font-bold">Giỏ hàng trống</h1>
        <Link href="/" className="text-lantern-400 mt-6 inline-block">
          ← Chọn quán
        </Link>
      </main>
    );
  }

  const problemFor = (menuItemId: string) =>
    quote?.lines.find((l) => l.menuItemId === menuItemId && l.problem)?.problem;
  const canDeliver = store ? store.fulfillment !== 'pickup' : true;
  const canPickup = store ? store.fulfillment !== 'delivery' : true;
  const isCustomer = status === 'authenticated' && user?.role === 'customer';

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold">Giỏ hàng</h1>
        <Link href={`/s/${cart.store.slug}`} className="text-lantern-400 text-sm">
          {cart.store.name} · thêm món
        </Link>
      </div>

      <FormError message={storeError} />

      <Card className="!py-2">
        <ul className="divide-y divide-white/5">
          {cart.lines.map((l) => {
            const problem = problemFor(l.menuItemId);
            const src = imageSrc(l.imageUrl);
            return (
              <li key={l.key} className="flex items-center gap-3 py-3">
                <div className="bg-night-800 flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                  {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : '🍲'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{l.name}</p>
                  {l.optionLabels.length > 0 && (
                    <p className="text-sm text-slate-400">{l.optionLabels.join(', ')}</p>
                  )}
                  <p className="text-sm">{formatVnd(l.unitPrice * l.quantity)}</p>
                  {problem && <p className="text-sm text-rose-400">{problem}</p>}
                </div>
                <div className="bg-night-800 flex items-center rounded-lg">
                  <button
                    type="button"
                    aria-label={`Giảm ${l.name}`}
                    onClick={() => cart.setQuantity(l.key, l.quantity - 1)}
                    className="h-9 w-9"
                  >
                    {l.quantity === 1 ? '🗑' : '−'}
                  </button>
                  <span className="w-6 text-center text-sm font-semibold">{l.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Tăng ${l.name}`}
                    onClick={() => cart.setQuantity(l.key, l.quantity + 1)}
                    className="h-9 w-9"
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <form onSubmit={placeOrder} noValidate className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Hình thức nhận">
            {(
              [
                ['delivery', '🛵 Giao tận nơi', canDeliver],
                ['pickup', '🏃 Tự đến lấy', canPickup],
              ] as const
            ).map(([value, label, enabled]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={fulfillment === value}
                disabled={!enabled}
                onClick={() => setFulfillment(value)}
                className={`rounded-xl border px-3 py-3 text-sm disabled:opacity-30 ${
                  fulfillment === value
                    ? 'border-lantern-400 bg-lantern-500/10 font-semibold'
                    : 'bg-night-800 border-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {fulfillment === 'delivery' ? (
            <>
              <Field
                id="address"
                label="Địa chỉ giao"
                placeholder="Số nhà, đường, phòng/toà nếu có"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setFieldErrors(({ address: _a, ...rest }) => rest);
                }}
                error={fieldErrors.address}
              />
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-300">Vị trí giao</span>
                  <GhostButton onClick={useMyLocation} disabled={locating}>
                    {locating ? 'Đang định vị…' : '📍 Vị trí của tôi'}
                  </GhostButton>
                </div>
                <LocationPicker value={location} onChange={setLocation} />
                <p className="text-sm text-slate-500">
                  {location
                    ? quote?.distanceKm != null
                      ? `Cách quán ${formatDistance(quote.distanceKm)}`
                      : 'Đã chọn vị trí'
                    : 'Bấm vào bản đồ để chọn chỗ giao (giúp quán tìm đường)'}
                </p>
              </div>
            </>
          ) : (
            store && (
              <p className="text-sm text-slate-300">
                Đến lấy tại: <strong>{store.address}</strong>
              </p>
            )
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          <Field
            id="customerName"
            name="customerName"
            label="Tên người nhận"
            defaultValue={user?.name}
            error={fieldErrors.customerName}
          />
          <Field
            id="customerPhone"
            name="customerPhone"
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            defaultValue={user?.phone}
            error={fieldErrors.customerPhone}
          />
          <TextArea
            id="note"
            name="note"
            label="Ghi chú cho quán (không bắt buộc)"
            placeholder="Ít cay, không hành, gọi trước khi tới…"
          />
        </Card>

        <Card className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-400">Tạm tính</span>
            <span>{formatVnd(quote?.subtotal ?? cart.subtotal)}</span>
          </div>
          {fulfillment === 'delivery' && (
            <div className="flex justify-between">
              <span className="text-slate-400">Phí giao</span>
              <span>{formatVnd(quote?.deliveryFee ?? store?.deliveryFee ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-white/5 pt-2 text-base font-bold">
            <span>Tổng cộng</span>
            <span className={quoting ? 'opacity-50' : ''}>
              {formatVnd(quote?.total ?? cart.subtotal)}
            </span>
          </div>
          <p className="text-slate-500">💵 Trả tiền mặt khi nhận hàng</p>
        </Card>

        {quote && quote.problems.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {quote.problems.map((p) => (
              <li key={p}>• {p}</li>
            ))}
          </ul>
        )}

        <FormError message={error} />

        {status === 'authenticated' && !isCustomer ? (
          <p className="rounded-xl bg-slate-800 px-4 py-3 text-center text-sm text-slate-300">
            Tài khoản {user?.role === 'merchant' ? 'chủ quán' : 'quản trị'} không đặt món được. Hãy
            đăng nhập bằng tài khoản khách.
          </p>
        ) : status === 'guest' ? (
          <Link
            href="/login?next=/cart"
            className="bg-lantern-500 text-night-950 rounded-xl px-4 py-3 text-center font-semibold"
          >
            Đăng nhập để đặt món
          </Link>
        ) : (
          <Button
            type="submit"
            loading={placing}
            disabled={quoting || !quote || quote.problems.length > 0}
          >
            Đặt đơn · {formatVnd(quote?.total ?? cart.subtotal)}
          </Button>
        )}
      </form>
    </main>
  );
}
