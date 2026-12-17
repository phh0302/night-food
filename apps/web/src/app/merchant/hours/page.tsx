'use client';

import {
  DAY_LABEL_VI,
  minuteToTime,
  timeToMinute,
  validateShifts,
  type Shift,
} from '@night-food/shared';
import { useState } from 'react';
import { RequireStore } from '@/components/merchant/require-store';
import { useMerchantStore } from '@/components/merchant/store-context';
import { Button, Card, FormError, GhostButton, Toggle } from '@/components/ui';
import { putJson } from '@/lib/api';
import type { MerchantStore } from '@/lib/types';

/** Thứ 2 → Chủ nhật, cách người Việt hay đọc lịch */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MAX_SHIFTS_PER_DAY = 3;

interface Row {
  open: string;
  close: string;
}
type Week = Record<number, Row[]>;

function toWeek(shifts: Shift[]): Week {
  const week: Week = Object.fromEntries(DAY_ORDER.map((d) => [d, []]));
  for (const s of shifts) {
    week[s.dayOfWeek].push({
      open: minuteToTime(s.openMinute),
      close: minuteToTime(s.closeMinute),
    });
  }
  return week;
}

function toShifts(week: Week): Shift[] | string {
  const out: Shift[] = [];
  for (const d of DAY_ORDER) {
    for (const r of week[d]) {
      const open = timeToMinute(r.open);
      const close = timeToMinute(r.close);
      if (open === null || close === null) return `${DAY_LABEL_VI[d]}: vui lòng nhập đủ giờ`;
      out.push({ dayOfWeek: d, openMinute: open, closeMinute: close });
    }
  }
  return out;
}

function HoursEditor({ store }: { store: MerchantStore }) {
  const { setStore } = useMerchantStore();
  const [week, setWeek] = useState<Week>(() => toWeek(store.hours));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const update = (fn: (w: Week) => Week) => {
    setSaved(false);
    setWeek((w) => fn(structuredClone(w)));
  };

  const setDayOpen = (d: number, open: boolean) =>
    update((w) => {
      w[d] = open ? [{ open: '18:00', close: '23:00' }] : [];
      return w;
    });

  const copyToAll = (from: number) =>
    update((w) => {
      for (const d of DAY_ORDER) w[d] = structuredClone(w[from]);
      return w;
    });

  async function save() {
    setError(null);
    const shifts = toShifts(week);
    if (typeof shifts === 'string') return setError(shifts);
    const invalid = validateShifts(shifts);
    if (invalid) return setError(invalid);

    setSaving(true);
    try {
      setStore(await putJson<MerchantStore>('/merchant/store/hours', { shifts }));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">Giờ mở cửa</h1>
        <p className="mt-1 text-sm text-slate-400">
          Giờ đóng nhỏ hơn giờ mở nghĩa là mở qua đêm, ví dụ 20:00 → 03:00 sáng hôm sau.
        </p>
      </div>

      <FormError message={error} />

      {DAY_ORDER.map((d) => {
        const rows = week[d];
        const isOpen = rows.length > 0;
        return (
          <Card key={d} className="flex flex-col gap-3 !p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{DAY_LABEL_VI[d]}</span>
              <div className="flex items-center gap-3">
                <span className="text-sm text-slate-400">{isOpen ? 'Mở cửa' : 'Nghỉ'}</span>
                <Toggle
                  checked={isOpen}
                  onChange={(v) => setDayOpen(d, v)}
                  label={`Mở cửa ${DAY_LABEL_VI[d]}`}
                />
              </div>
            </div>

            {rows.map((r, i) => {
              const overnight = r.close !== '' && r.open !== '' && r.close < r.open;
              return (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    aria-label={`${DAY_LABEL_VI[d]} ca ${i + 1} giờ mở`}
                    value={r.open}
                    onChange={(e) =>
                      update((w) => {
                        w[d][i].open = e.target.value;
                        return w;
                      })
                    }
                    className="bg-night-800 rounded-lg border border-white/10 px-3 py-2"
                  />
                  <span className="text-slate-500">→</span>
                  <input
                    type="time"
                    aria-label={`${DAY_LABEL_VI[d]} ca ${i + 1} giờ đóng`}
                    value={r.close}
                    onChange={(e) =>
                      update((w) => {
                        w[d][i].close = e.target.value;
                        return w;
                      })
                    }
                    className="bg-night-800 rounded-lg border border-white/10 px-3 py-2"
                  />
                  {overnight && (
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-200">
                      🌙 qua đêm
                    </span>
                  )}
                  {rows.length > 1 && (
                    <button
                      type="button"
                      aria-label="Xoá ca"
                      onClick={() =>
                        update((w) => {
                          w[d].splice(i, 1);
                          return w;
                        })
                      }
                      className="ml-auto px-2 text-slate-500 hover:text-rose-400"
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}

            {isOpen && (
              <div className="flex flex-wrap gap-2">
                {rows.length < MAX_SHIFTS_PER_DAY && (
                  <GhostButton
                    onClick={() =>
                      update((w) => {
                        w[d].push({ open: '06:00', close: '10:00' });
                        return w;
                      })
                    }
                  >
                    + Thêm ca
                  </GhostButton>
                )}
                <GhostButton onClick={() => copyToAll(d)}>Áp dụng cho mọi ngày</GhostButton>
              </div>
            )}
          </Card>
        );
      })}

      <div className="bg-night-950/90 sticky bottom-0 -mx-4 flex flex-col gap-2 px-4 py-3 backdrop-blur">
        <Button onClick={save} loading={saving}>
          Lưu giờ mở cửa
        </Button>
        {saved && (
          <p role="status" className="text-center text-sm text-emerald-400">
            ✓ Đã lưu
          </p>
        )}
      </div>
    </div>
  );
}

export default function HoursPage() {
  return <RequireStore>{(store) => <HoursEditor store={store} />}</RequireStore>;
}
