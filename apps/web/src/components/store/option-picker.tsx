'use client';

import { formatVnd } from '@night-food/shared';
import { useEffect, useMemo, useState } from 'react';
import { imageSrc } from '@/lib/api';
import type { MenuItem } from '@/lib/types';
import { Button } from '../ui';

export interface PickedItem {
  quantity: number;
  optionIds: string[];
  optionLabels: string[];
  unitPrice: number;
}

/** Popup chọn tuỳ chọn món (size, topping…) và số lượng */
export function OptionPicker({
  item,
  onAdd,
  onClose,
}: {
  item: MenuItem;
  onAdd: (picked: PickedItem) => void;
  onClose: () => void;
}) {
  // Nhóm bắt buộc chọn đúng 1 → chọn sẵn lựa chọn đầu tiên còn hàng cho nhanh
  const [selected, setSelected] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      item.optionGroups.map((g) => {
        const first = g.options.find((o) => o.isAvailable !== false);
        return [g.name, g.minSelect === 1 && g.maxSelect === 1 && first?.id ? [first.id] : []];
      }),
    ),
  );
  const [quantity, setQuantity] = useState(1);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const toggle = (groupName: string, optionId: string, single: boolean, max: number) =>
    setSelected((s) => {
      const cur = s[groupName] ?? [];
      if (single) return { ...s, [groupName]: [optionId] };
      if (cur.includes(optionId)) return { ...s, [groupName]: cur.filter((x) => x !== optionId) };
      if (cur.length >= max) return s; // đã đủ số tối đa
      return { ...s, [groupName]: [...cur, optionId] };
    });

  const { unitPrice, labels, missing } = useMemo(() => {
    let price = item.price;
    const labels: string[] = [];
    const missing: string[] = [];
    for (const g of item.optionGroups) {
      const ids = selected[g.name] ?? [];
      for (const o of g.options) {
        if (o.id && ids.includes(o.id)) {
          price += o.extraPrice;
          labels.push(o.name);
        }
      }
      if (ids.length < g.minSelect) missing.push(g.name);
    }
    return { unitPrice: price, labels, missing };
  }, [item, selected]);

  const src = imageSrc(item.imageUrl);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        onClick={(e) => e.stopPropagation()}
        className="bg-night-900 flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl"
      >
        <div className="overflow-y-auto p-5">
          <div className="flex items-start gap-4">
            {src && (
              // Ảnh do người dùng tải lên, kích thước không cố định nên dùng thẻ img thường
              <img src={src} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold">{item.name}</h2>
              {item.description && (
                <p className="mt-1 text-sm text-slate-400">{item.description}</p>
              )}
              <p className="text-lantern-400 mt-1 font-semibold">{formatVnd(item.price)}</p>
            </div>
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="p-1 text-slate-400"
            >
              ✕
            </button>
          </div>

          {item.optionGroups.map((g) => {
            const single = g.maxSelect === 1;
            const ids = selected[g.name] ?? [];
            const isMissing = tried && ids.length < g.minSelect;
            return (
              <fieldset key={g.name} className="mt-5">
                <legend className="flex w-full items-baseline justify-between">
                  <span className="font-semibold">{g.name}</span>
                  <span className={`text-xs ${isMissing ? 'text-rose-400' : 'text-slate-500'}`}>
                    {g.minSelect > 0
                      ? single
                        ? 'Bắt buộc, chọn 1'
                        : `Bắt buộc, chọn ${g.minSelect}–${g.maxSelect}`
                      : `Không bắt buộc, tối đa ${g.maxSelect}`}
                  </span>
                </legend>
                <div className="mt-2 flex flex-col">
                  {g.options.map((o) => {
                    const disabled = o.isAvailable === false;
                    const checked = !!o.id && ids.includes(o.id);
                    const full = !single && !checked && ids.length >= g.maxSelect;
                    return (
                      <label
                        key={o.id}
                        className={`flex cursor-pointer items-center gap-3 border-b border-white/5 py-3 ${
                          disabled || full ? 'cursor-not-allowed opacity-40' : ''
                        }`}
                      >
                        <input
                          type={single ? 'radio' : 'checkbox'}
                          name={`${item.id}-${g.name}`}
                          checked={checked}
                          disabled={disabled || full}
                          onChange={() => o.id && toggle(g.name, o.id, single, g.maxSelect)}
                          className="accent-lantern-500 h-5 w-5"
                        />
                        <span className="flex-1">
                          {o.name}
                          {disabled && <span className="ml-2 text-xs text-slate-500">(hết)</span>}
                        </span>
                        {o.extraPrice > 0 && (
                          <span className="text-sm text-slate-400">+{formatVnd(o.extraPrice)}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 border-t border-white/5 p-4">
          {tried && missing.length > 0 && (
            <p role="alert" className="text-center text-sm text-rose-400">
              Vui lòng chọn {missing.join(', ')}
            </p>
          )}
          <div className="flex items-center gap-3">
            <div className="bg-night-800 flex items-center rounded-xl">
              <button
                type="button"
                aria-label="Giảm số lượng"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="h-12 w-12 text-xl"
              >
                −
              </button>
              <span aria-live="polite" className="w-8 text-center font-semibold">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Tăng số lượng"
                onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                className="h-12 w-12 text-xl"
              >
                +
              </button>
            </div>
            <Button
              className="flex-1"
              onClick={() => {
                setTried(true);
                if (missing.length) return;
                onAdd({
                  quantity,
                  optionIds: Object.values(selected).flat(),
                  optionLabels: labels,
                  unitPrice,
                });
              }}
            >
              Thêm · {formatVnd(unitPrice * quantity)}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
