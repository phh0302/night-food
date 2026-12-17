'use client';

import { formatDistance, formatVnd } from '@night-food/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { describeToday } from '@/lib/hours';
import type { PublicStore } from '@/lib/types';
import { GhostButton } from './ui';

const LOCATION_KEY = 'nf_my_location';

const FULFILLMENT_LABEL = { both: 'Giao & tự lấy', delivery: 'Giao tận nơi', pickup: 'Tự đến lấy' };

/** Danh sách quán: trang chủ render sẵn từ server, bấm "Gần tôi" thì sắp lại theo khoảng cách */
export function StoreList({ initialStores }: { initialStores: PublicStore[] }) {
  const [stores, setStores] = useState(initialStores);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nearMe, setNearMe] = useState(false);

  async function loadNear(lat: number, lng: number) {
    setStores(await api<PublicStore[]>(`/stores?lat=${lat}&lng=${lng}`));
    setNearMe(true);
  }

  // Lần trước đã cho phép vị trí thì dùng lại luôn
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCATION_KEY);
      if (saved) {
        const { lat, lng } = JSON.parse(saved) as { lat: number; lng: number };
        void loadNear(lat, lng).catch(() => {});
      }
    } catch {
      /* bỏ qua */
    }
  }, []);

  function locate() {
    if (!navigator.geolocation) return setError('Trình duyệt không hỗ trợ định vị');
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          localStorage.setItem(
            LOCATION_KEY,
            JSON.stringify({ lat: coords.latitude, lng: coords.longitude }),
          );
        } catch {
          /* bỏ qua */
        }
        try {
          await loadNear(coords.latitude, coords.longitude);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Không tải được danh sách quán');
        }
        setLocating(false);
      },
      () => {
        setError('Không lấy được vị trí. Hãy cho phép trình duyệt truy cập vị trí.');
        setLocating(false);
      },
      { timeout: 10_000 },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Quán ăn đêm</h2>
        {!nearMe && (
          <GhostButton onClick={locate} disabled={locating}>
            {locating ? 'Đang định vị…' : '📍 Gần tôi'}
          </GhostButton>
        )}
      </div>
      {error && <p className="text-sm text-rose-400">{error}</p>}
      {!stores.length && <p className="text-slate-400">Chưa có quán nào. Quay lại sau nhé!</p>}
      <ul className="flex flex-col gap-3">
        {stores.map((s) => (
          <li key={s.id}>
            <Link
              href={`/s/${s.slug}`}
              className={`bg-night-900 block rounded-2xl p-4 transition hover:ring-1 hover:ring-white/10 ${
                s.isOpenNow ? '' : 'opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{s.name}</h3>
                  <p className="truncate text-sm text-slate-400">
                    {s.distanceKm != null && (
                      <span className="text-slate-300">{formatDistance(s.distanceKm)} · </span>
                    )}
                    {s.address}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    s.isOpenNow
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {s.isOpenNow ? 'Đang mở' : 'Đã đóng'}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                🕒 {describeToday(s.hours)} · {FULFILLMENT_LABEL[s.fulfillment]}
                {s.fulfillment !== 'pickup' && ` · ship ${formatVnd(s.deliveryFee)}`}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
