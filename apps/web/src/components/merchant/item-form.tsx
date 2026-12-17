'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { imageSrc, patchJson, postJson, uploadImage } from '@/lib/api';
import { formatVnd, parseVnd } from '@/lib/format';
import type { Category, MenuItem, OptionGroup } from '@/lib/types';
import {
  Button,
  ConfirmDeleteButton,
  Field,
  FormError,
  GhostButton,
  Select,
  TextArea,
} from '../ui';

interface GroupDraft {
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { name: string; extraPrice: string }[];
}

const toDraft = (g: OptionGroup): GroupDraft => ({
  name: g.name,
  minSelect: g.minSelect,
  maxSelect: g.maxSelect,
  options: g.options.map((o) => ({ name: o.name, extraPrice: String(o.extraPrice) })),
});

/** Mẫu nhóm tuỳ chọn hay dùng để chủ quán đỡ phải gõ */
const PRESETS: Record<string, GroupDraft> = {
  Size: {
    name: 'Size',
    minSelect: 1,
    maxSelect: 1,
    options: [
      { name: 'Vừa', extraPrice: '0' },
      { name: 'Lớn', extraPrice: '10000' },
    ],
  },
  Topping: {
    name: 'Topping',
    minSelect: 0,
    maxSelect: 3,
    options: [{ name: '', extraPrice: '5000' }],
  },
  'Mức cay': {
    name: 'Mức cay',
    minSelect: 1,
    maxSelect: 1,
    options: ['Không cay', 'Cay vừa', 'Cay nhiều'].map((name) => ({ name, extraPrice: '0' })),
  },
};

function validateGroups(groups: GroupDraft[]): string | null {
  for (const [i, g] of groups.entries()) {
    const label = g.name.trim() || `Nhóm ${i + 1}`;
    if (!g.name.trim()) return `${label}: chưa đặt tên nhóm`;
    if (!g.options.length) return `${label}: cần ít nhất 1 lựa chọn`;
    if (g.options.some((o) => !o.name.trim())) return `${label}: có lựa chọn chưa đặt tên`;
    if (g.minSelect > g.maxSelect) return `${label}: số chọn tối thiểu lớn hơn tối đa`;
    if (g.maxSelect > g.options.length) return `${label}: số chọn tối đa lớn hơn số lựa chọn`;
  }
  return null;
}

export function ItemForm({
  item,
  categories,
  defaultCategoryId,
  onSaved,
  onClose,
  onDelete,
}: {
  item: MenuItem | null;
  categories: Category[];
  defaultCategoryId: string | null;
  onSaved: (item: MenuItem) => void;
  onClose: () => void;
  /** Có khi đang sửa món đã tồn tại */
  onDelete?: () => Promise<void>;
}) {
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [imageUrl, setImageUrl] = useState<string | null>(item?.imageUrl ?? null);
  const [groups, setGroups] = useState<GroupDraft[]>(item?.optionGroups.map(toDraft) ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string>();
  const [priceError, setPriceError] = useState<string>();
  const dialogRef = useRef<HTMLDivElement>(null);

  // Đóng bằng phím Esc, khoá cuộn trang phía sau
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const editGroup = (gi: number, fn: (g: GroupDraft) => void) =>
    setGroups((gs) => {
      const next = structuredClone(gs);
      fn(next[gi]);
      return next;
    });

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      setImageUrl(await uploadImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải ảnh thất bại');
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const name = f.name.trim();
    const priceNum = parseVnd(price);
    setNameError(name ? undefined : 'Vui lòng nhập tên món');
    setPriceError(price.trim() ? undefined : 'Vui lòng nhập giá');
    if (!name || !price.trim()) return;
    const groupError = validateGroups(groups);
    if (groupError) return setError(groupError);

    const body = {
      name,
      description: f.description.trim() || undefined,
      price: priceNum,
      categoryId: f.categoryId || null,
      imageUrl,
      optionGroups: groups.map((g) => ({
        name: g.name.trim(),
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: g.options.map((o) => ({
          name: o.name.trim(),
          extraPrice: parseVnd(o.extraPrice),
        })),
      })),
    };

    setSaving(true);
    try {
      const saved = item
        ? await patchJson<MenuItem>(`/merchant/menu-items/${item.id}`, body)
        : await postJson<MenuItem>('/merchant/menu-items', body);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu thất bại');
      setSaving(false);
    }
  }

  const src = imageSrc(imageUrl);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={item ? 'Sửa món' : 'Thêm món'}
        onClick={(e) => e.stopPropagation()}
        className="bg-night-900 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">{item ? 'Sửa món' : 'Thêm món'}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="p-2 text-slate-400">
            ✕
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          onInput={(e) => {
            const id = (e.target as HTMLElement).id;
            if (id === 'item-name') setNameError(undefined);
            if (id === 'item-price') setPriceError(undefined);
          }}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormError message={error} />

          <div className="flex items-center gap-4">
            <label className="bg-night-800 relative flex h-24 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/20 text-center text-xs text-slate-400">
              {src ? (
                <img src={src} alt="Ảnh món" className="h-full w-full object-cover" />
              ) : uploading ? (
                'Đang tải…'
              ) : (
                '+ Ảnh món'
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Chọn ảnh món"
                onChange={(e) => void onPickImage(e.target.files?.[0])}
              />
            </label>
            <div className="text-sm text-slate-400">
              Ảnh JPG, PNG hoặc WEBP, tối đa 2MB.
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="mt-1 block text-rose-400"
                >
                  Bỏ ảnh
                </button>
              )}
            </div>
          </div>

          <Field
            id="item-name"
            name="name"
            label="Tên món"
            defaultValue={item?.name}
            error={nameError}
          />
          <Field
            id="item-price"
            label={`Giá${price ? ` (${formatVnd(parseVnd(price))})` : ''}`}
            inputMode="numeric"
            placeholder="45000"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            error={priceError}
          />
          <Select
            id="item-category"
            name="categoryId"
            label="Danh mục"
            defaultValue={item ? (item.categoryId ?? '') : (defaultCategoryId ?? '')}
          >
            <option value="">Chưa phân loại</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <TextArea
            id="item-description"
            name="description"
            label="Mô tả (không bắt buộc)"
            defaultValue={item?.description ?? ''}
          />

          <div className="flex flex-col gap-3">
            <div>
              <h3 className="font-semibold">Tuỳ chọn</h3>
              <p className="text-sm text-slate-400">Size, topping, mức cay… Không có thì bỏ qua.</p>
            </div>

            {groups.map((g, gi) => (
              <div key={gi} className="bg-night-800 flex flex-col gap-3 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <input
                    aria-label="Tên nhóm tuỳ chọn"
                    placeholder="Tên nhóm, vd Size"
                    value={g.name}
                    onChange={(e) => editGroup(gi, (x) => void (x.name = e.target.value))}
                    className="bg-night-900 flex-1 rounded-lg border border-white/10 px-3 py-2 font-semibold"
                  />
                  <button
                    type="button"
                    aria-label="Xoá nhóm"
                    onClick={() => setGroups((gs) => gs.filter((_, i) => i !== gi))}
                    className="px-2 text-slate-500 hover:text-rose-400"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
                  Khách chọn từ
                  <input
                    type="number"
                    min={0}
                    aria-label="Chọn tối thiểu"
                    value={g.minSelect}
                    onChange={(e) =>
                      editGroup(gi, (x) => void (x.minSelect = Number(e.target.value)))
                    }
                    className="bg-night-900 w-16 rounded-lg border border-white/10 px-2 py-1"
                  />
                  đến
                  <input
                    type="number"
                    min={1}
                    aria-label="Chọn tối đa"
                    value={g.maxSelect}
                    onChange={(e) =>
                      editGroup(gi, (x) => void (x.maxSelect = Number(e.target.value)))
                    }
                    className="bg-night-900 w-16 rounded-lg border border-white/10 px-2 py-1"
                  />
                  <span className="text-slate-500">
                    {g.minSelect > 0 ? '(bắt buộc)' : '(không bắt buộc)'}
                  </span>
                </div>
                {g.options.map((o, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <input
                      aria-label="Tên lựa chọn"
                      placeholder="Tên lựa chọn"
                      value={o.name}
                      onChange={(e) =>
                        editGroup(gi, (x) => void (x.options[oi].name = e.target.value))
                      }
                      className="bg-night-900 min-w-0 flex-1 rounded-lg border border-white/10 px-3 py-2"
                    />
                    <input
                      aria-label="Giá thêm"
                      inputMode="numeric"
                      placeholder="+0"
                      value={o.extraPrice}
                      onChange={(e) =>
                        editGroup(gi, (x) => void (x.options[oi].extraPrice = e.target.value))
                      }
                      className="bg-night-900 w-24 rounded-lg border border-white/10 px-3 py-2 text-right"
                    />
                    <button
                      type="button"
                      aria-label="Xoá lựa chọn"
                      disabled={g.options.length === 1}
                      onClick={() => editGroup(gi, (x) => void x.options.splice(oi, 1))}
                      className="px-1 text-slate-500 hover:text-rose-400 disabled:opacity-30"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <GhostButton
                  onClick={() =>
                    editGroup(gi, (x) => void x.options.push({ name: '', extraPrice: '0' }))
                  }
                >
                  + Lựa chọn
                </GhostButton>
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              {Object.keys(PRESETS).map((k) => (
                <GhostButton
                  key={k}
                  onClick={() => setGroups((gs) => [...gs, structuredClone(PRESETS[k])])}
                >
                  + {k}
                </GhostButton>
              ))}
              <GhostButton
                onClick={() =>
                  setGroups((gs) => [
                    ...gs,
                    {
                      name: '',
                      minSelect: 0,
                      maxSelect: 1,
                      options: [{ name: '', extraPrice: '0' }],
                    },
                  ])
                }
              >
                + Nhóm khác
              </GhostButton>
            </div>
          </div>

          <Button type="submit" loading={saving || uploading} className="mt-2">
            {item ? 'Lưu món' : 'Thêm món'}
          </Button>
          {onDelete && (
            <div className="flex justify-center">
              <ConfirmDeleteButton
                label="Xoá món này"
                onConfirm={async () => {
                  setError(null);
                  try {
                    await onDelete();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Xoá thất bại');
                  }
                }}
              />
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
