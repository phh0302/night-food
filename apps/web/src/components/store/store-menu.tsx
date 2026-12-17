'use client';

import { formatVnd } from '@night-food/shared';
import Link from 'next/link';
import { useState } from 'react';
import { imageSrc } from '@/lib/api';
import { useCart, type CartLine, type CartStore } from '@/lib/cart';
import type { MenuItem, PublicStoreDetail } from '@/lib/types';
import { Button, GhostButton } from '../ui';
import { OptionPicker, type PickedItem } from './option-picker';

type PendingAdd = { line: Omit<CartLine, 'key'> } | null;

function ItemCard({ item, onAdd }: { item: MenuItem; onAdd: () => void }) {
  const src = imageSrc(item.imageUrl);
  return (
    <li>
      <button
        type="button"
        disabled={!item.isAvailable}
        onClick={onAdd}
        aria-label={`Thêm ${item.name}`}
        className="flex w-full items-center gap-3 py-3 text-left disabled:cursor-not-allowed"
      >
        <div className={`min-w-0 flex-1 ${item.isAvailable ? '' : 'opacity-40'}`}>
          <p className="font-medium">{item.name}</p>
          {item.description && (
            <p className="line-clamp-2 text-sm text-slate-400">{item.description}</p>
          )}
          <p className="mt-1 font-semibold">
            {formatVnd(item.price)}
            {!item.isAvailable && <span className="ml-2 text-sm text-rose-300">Hết món</span>}
          </p>
        </div>
        <div className="relative shrink-0">
          <div
            className={`bg-night-800 flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl text-2xl ${
              item.isAvailable ? '' : 'opacity-40 grayscale'
            }`}
          >
            {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : '🍲'}
          </div>
          {item.isAvailable && (
            <span className="bg-lantern-500 text-night-950 absolute -right-1 -bottom-1 flex h-8 w-8 items-center justify-center rounded-full text-xl font-bold shadow">
              +
            </span>
          )}
        </div>
      </button>
    </li>
  );
}

export function StoreMenu({ store }: { store: PublicStoreDetail }) {
  const cart = useCart();
  const [picking, setPicking] = useState<MenuItem | null>(null);
  const [conflict, setConflict] = useState<PendingAdd>(null);
  const [toast, setToast] = useState<string | null>(null);

  const cartStore: CartStore = { id: store.id, name: store.name, slug: store.slug };

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 1800);
  }

  function addLine(item: MenuItem, picked: PickedItem) {
    const line: Omit<CartLine, 'key'> = {
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      unitPrice: picked.unitPrice,
      quantity: picked.quantity,
      optionIds: picked.optionIds,
      optionLabels: picked.optionLabels,
    };
    if (cart.add(cartStore, line) === 'other-store') return setConflict({ line });
    showToast(`Đã thêm ${picked.quantity} ${item.name}`);
  }

  function onItemClick(item: MenuItem) {
    if (item.optionGroups.length) return setPicking(item);
    addLine(item, { quantity: 1, optionIds: [], optionLabels: [], unitPrice: item.price });
  }

  const sections = [
    ...store.categories.map((c) => ({
      id: c.id,
      name: c.name,
      items: store.menuItems.filter((i) => i.categoryId === c.id),
    })),
    {
      id: 'khac',
      name: 'Món khác',
      items: store.menuItems.filter((i) => !i.categoryId),
    },
  ].filter((s) => s.items.length);

  const inThisStore = cart.store?.id === store.id && cart.count > 0;

  return (
    <>
      {sections.length > 1 && (
        <nav
          aria-label="Danh mục"
          className="bg-night-950/95 sticky top-14 z-10 -mx-4 flex gap-2 overflow-x-auto px-4 py-2 backdrop-blur"
        >
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#cat-${s.id}`}
              className="bg-night-800 shrink-0 rounded-full px-3 py-1.5 text-sm text-slate-300"
            >
              {s.name}
            </a>
          ))}
        </nav>
      )}

      {sections.length === 0 && (
        <p className="py-10 text-center text-slate-400">Quán chưa có món.</p>
      )}

      {sections.map((s) => (
        <section key={s.id} id={`cat-${s.id}`} className="scroll-mt-28 pt-4">
          <h2 className="text-lg font-bold">{s.name}</h2>
          <ul className="divide-y divide-white/5">
            {s.items.map((item) => (
              <ItemCard key={item.id} item={item} onAdd={() => onItemClick(item)} />
            ))}
          </ul>
        </section>
      ))}

      {/* chừa chỗ cho thanh giỏ hàng */}
      <div className="h-24" />

      {inThisStore && (
        <div className="fixed inset-x-0 bottom-0 z-20 p-3">
          <Link
            href="/cart"
            className="bg-lantern-500 text-night-950 mx-auto flex max-w-md items-center justify-between rounded-2xl px-5 py-4 font-semibold shadow-lg"
          >
            <span>🛒 {cart.count} món</span>
            <span>Xem giỏ · {formatVnd(cart.subtotal)}</span>
          </Link>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="bg-night-800 fixed inset-x-0 bottom-24 z-30 mx-auto w-fit rounded-full px-4 py-2 text-sm shadow-lg"
        >
          ✓ {toast}
        </div>
      )}

      {picking && (
        <OptionPicker
          item={picking}
          onClose={() => setPicking(null)}
          onAdd={(picked) => {
            addLine(picking, picked);
            setPicking(null);
          }}
        />
      )}

      {conflict && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            className="bg-night-900 max-w-sm rounded-2xl p-5"
          >
            <h2 className="text-lg font-bold">Đổi sang quán này?</h2>
            <p className="mt-2 text-sm text-slate-300">
              Giỏ hàng đang có món của <strong>{cart.store?.name}</strong>. Mỗi đơn chỉ đặt từ một
              quán, thêm món này sẽ xoá giỏ cũ.
            </p>
            <div className="mt-5 flex gap-2">
              <GhostButton className="flex-1" onClick={() => setConflict(null)}>
                Giữ giỏ cũ
              </GhostButton>
              <Button
                className="flex-1"
                onClick={() => {
                  cart.replaceWith(cartStore, conflict.line);
                  setConflict(null);
                  showToast(`Đã thêm ${conflict.line.name}`);
                }}
              >
                Xoá & thêm
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
