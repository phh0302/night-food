'use client';

import dynamic from 'next/dynamic';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { patchJson, postJson } from '@/lib/api';
import { formatVnd, parseVnd } from '@/lib/format';
import type { MerchantStore, StoreInput } from '@/lib/types';
import {
  clearFieldErrorOnInput,
  phoneSchema,
  toFieldErrors,
  type FieldErrors,
} from '@/lib/validation';
import { Button, Field, FormError, GhostButton, TextArea } from '../ui';
import type { LatLng } from './location-picker';

// Leaflet cần window nên chỉ tải ở trình duyệt
const LocationPicker = dynamic(() => import('./location-picker'), {
  ssr: false,
  loading: () => <div className="bg-night-800 h-64 animate-pulse rounded-xl" />,
});

const schema = z.object({
  name: z.string().trim().min(2, 'Tên quán phải từ 2 ký tự').max(120, 'Tên quán tối đa 120 ký tự'),
  description: z.string().trim().max(500, 'Mô tả tối đa 500 ký tự'),
  phone: phoneSchema,
  address: z.string().trim().min(5, 'Vui lòng nhập địa chỉ quán').max(255),
  lat: z.number({ message: 'Vui lòng chọn vị trí quán trên bản đồ' }),
  lng: z.number({ message: 'Vui lòng chọn vị trí quán trên bản đồ' }),
  fulfillment: z.enum(['delivery', 'pickup', 'both']),
  deliveryRadiusKm: z
    .number({ message: 'Bán kính không hợp lệ' })
    .min(0.5, 'Tối thiểu 0.5 km')
    .max(30, 'Tối đa 30 km'),
  deliveryFee: z.number().max(200_000, 'Phí giao tối đa 200.000đ'),
  minOrder: z.number().max(5_000_000, 'Đơn tối thiểu quá lớn'),
});

const FULFILLMENT = [
  { value: 'both', label: 'Giao + tự lấy' },
  { value: 'delivery', label: 'Chỉ giao' },
  { value: 'pickup', label: 'Chỉ tự lấy' },
] as const;

export function StoreForm({
  store,
  onSaved,
}: {
  store: MerchantStore | null;
  onSaved: (s: MerchantStore) => void;
}) {
  const [location, setLocation] = useState<LatLng | null>(
    store ? { lat: store.lat, lng: store.lng } : null,
  );
  const [fulfillment, setFulfillment] = useState<StoreInput['fulfillment']>(
    store?.fulfillment ?? 'both',
  );
  const [fee, setFee] = useState(store ? String(store.deliveryFee) : '15000');
  const [minOrder, setMinOrder] = useState(store ? String(store.minOrder) : '0');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);

  /** Chọn vị trí xong thì xoá lỗi "chưa chọn vị trí" ngay, không đợi bấm lưu lại */
  function pickLocation(p: LatLng) {
    setLocation(p);
    setErrors(({ lat: _lat, lng: _lng, ...rest }) => rest);
  }

  function useMyLocation() {
    if (!navigator.geolocation) return setFormError('Trình duyệt không hỗ trợ định vị');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pickLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setFormError('Không lấy được vị trí, hãy bấm chọn trên bản đồ');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSaved(false);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const parsed = schema.safeParse({
      ...f,
      lat: location?.lat,
      lng: location?.lng,
      fulfillment,
      deliveryRadiusKm: Number(f.deliveryRadiusKm),
      deliveryFee: parseVnd(fee),
      minOrder: parseVnd(minOrder),
    });
    if (!parsed.success) {
      const errs = toFieldErrors(parsed.error);
      if (errs.lng && !errs.lat) errs.lat = errs.lng;
      return setErrors(errs);
    }
    setErrors({});

    const body: StoreInput = {
      ...parsed.data,
      lat: Number(parsed.data.lat.toFixed(6)),
      lng: Number(parsed.data.lng.toFixed(6)),
      deliveryRadiusKm: Math.round(parsed.data.deliveryRadiusKm * 10) / 10,
      description: parsed.data.description || null,
    };
    setLoading(true);
    try {
      const result = store
        ? await patchJson<MerchantStore>('/merchant/store', body)
        : await postJson<MerchantStore>('/merchant/store', body);
      setSaved(true);
      onSaved(result);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Lưu thất bại');
    } finally {
      setLoading(false);
    }
  }

  const delivers = fulfillment !== 'pickup';

  return (
    <form
      onSubmit={onSubmit}
      onInput={clearFieldErrorOnInput(setErrors)}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormError message={formError} />

      <Field
        id="name"
        name="name"
        label="Tên quán"
        defaultValue={store?.name}
        error={errors.name}
      />
      <TextArea
        id="description"
        name="description"
        label="Giới thiệu ngắn (không bắt buộc)"
        placeholder="Món đặc trưng, phong cách quán…"
        defaultValue={store?.description ?? ''}
      />
      {errors.description && <p className="-mt-3 text-sm text-rose-400">{errors.description}</p>}
      <Field
        id="phone"
        name="phone"
        label="Số điện thoại quán"
        type="tel"
        inputMode="tel"
        defaultValue={store?.phone}
        error={errors.phone}
      />
      <Field
        id="address"
        name="address"
        label="Địa chỉ"
        placeholder="Số nhà, đường, quận, thành phố"
        defaultValue={store?.address}
        error={errors.address}
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-300">Vị trí trên bản đồ</span>
          <GhostButton onClick={useMyLocation} disabled={locating}>
            {locating ? 'Đang định vị…' : '📍 Dùng vị trí hiện tại'}
          </GhostButton>
        </div>
        <LocationPicker value={location} onChange={pickLocation} />
        <p className={`text-sm ${errors.lat ? 'text-rose-400' : 'text-slate-500'}`}>
          {errors.lat ??
            (location
              ? `Đã chọn: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}. Kéo ghim để chỉnh.`
              : 'Bấm vào bản đồ để đặt ghim đúng vị trí quán.')}
        </p>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-slate-300">Hình thức bán</legend>
        <div className="grid grid-cols-3 gap-2">
          {FULFILLMENT.map((o) => (
            <label
              key={o.value}
              className={`cursor-pointer rounded-xl border px-2 py-2.5 text-center text-sm ${
                fulfillment === o.value
                  ? 'border-lantern-400 bg-lantern-500/10 font-semibold'
                  : 'bg-night-800 border-white/10'
              }`}
            >
              <input
                type="radio"
                className="sr-only"
                checked={fulfillment === o.value}
                onChange={() => setFulfillment(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      {delivers && (
        <div className="grid grid-cols-2 gap-3">
          <Field
            id="deliveryRadiusKm"
            name="deliveryRadiusKm"
            label="Giao trong bán kính (km)"
            type="number"
            step="0.5"
            min="0.5"
            max="30"
            inputMode="decimal"
            defaultValue={store?.deliveryRadiusKm ?? 3}
            error={errors.deliveryRadiusKm}
          />
          <Field
            id="deliveryFee"
            label={`Phí giao (${formatVnd(parseVnd(fee))})`}
            inputMode="numeric"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            error={errors.deliveryFee}
          />
        </div>
      )}
      {!delivers && (
        <input type="hidden" name="deliveryRadiusKm" value={store?.deliveryRadiusKm ?? 3} />
      )}

      <Field
        id="minOrder"
        label={`Đơn tối thiểu (${formatVnd(parseVnd(minOrder))}), nhập 0 nếu không giới hạn`}
        inputMode="numeric"
        value={minOrder}
        onChange={(e) => setMinOrder(e.target.value)}
        error={errors.minOrder}
      />

      <Button type="submit" loading={loading} className="mt-2">
        {store ? 'Lưu thay đổi' : 'Tạo quán'}
      </Button>
      {saved && store && (
        <p role="status" className="text-center text-sm text-emerald-400">
          ✓ Đã lưu
        </p>
      )}
    </form>
  );
}
