'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export interface CartStore {
  id: string;
  name: string;
  slug: string;
}

export interface CartLine {
  /** menuItemId + các optionId đã sắp xếp: cùng món cùng tuỳ chọn thì gộp dòng */
  key: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  /** Giá tạm tính lúc thêm vào giỏ; giá chính thức do server tính khi đặt */
  unitPrice: number;
  quantity: number;
  optionIds: string[];
  optionLabels: string[];
}

interface CartState {
  store: CartStore | null;
  lines: CartLine[];
}

interface CartContextValue extends CartState {
  hydrated: boolean;
  count: number;
  subtotal: number;
  /** Trả 'other-store' nếu giỏ đang có món của quán khác (không thêm) */
  add: (store: CartStore, line: Omit<CartLine, 'key'>) => 'ok' | 'other-store';
  /** Xoá giỏ cũ rồi thêm món của quán mới */
  replaceWith: (store: CartStore, line: Omit<CartLine, 'key'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const STORAGE_KEY = 'nf_cart_v1';
const EMPTY: CartState = { store: null, lines: [] };
const CartContext = createContext<CartContextValue | null>(null);

const lineKey = (menuItemId: string, optionIds: string[]) =>
  [menuItemId, ...[...optionIds].sort()].join('|');

function load(): CartState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as CartState;
    return parsed && Array.isArray(parsed.lines) ? parsed : EMPTY;
  } catch {
    return EMPTY; // localStorage bị chặn hoặc dữ liệu hỏng
  }
}

function save(state: CartState) {
  try {
    if (state.lines.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* trình duyệt chặn lưu trữ: giỏ chỉ sống trong tab hiện tại */
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CartState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);

  // Đọc giỏ sau khi trang đã hiện (tránh lệch giữa server và trình duyệt)
  useEffect(() => {
    setState(load());
    setHydrated(true);
    // Đồng bộ giữa nhiều tab
    const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && setState(load());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((fn: (s: CartState) => CartState) => {
    setState((prev) => {
      const next = fn(prev);
      const normalized = next.lines.length ? next : EMPTY;
      save(normalized);
      return normalized;
    });
  }, []);

  const addTo = (s: CartState, store: CartStore, line: Omit<CartLine, 'key'>): CartState => {
    const key = lineKey(line.menuItemId, line.optionIds);
    const existing = s.lines.find((l) => l.key === key);
    const lines = existing
      ? s.lines.map((l) =>
          l.key === key ? { ...l, quantity: Math.min(50, l.quantity + line.quantity) } : l,
        )
      : [...s.lines, { ...line, key }];
    return { store, lines };
  };

  const add = useCallback<CartContextValue['add']>(
    (store, line) => {
      const current = load();
      if (current.store && current.store.id !== store.id && current.lines.length)
        return 'other-store';
      update((s) => addTo(s, store, line));
      return 'ok';
    },
    [update],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      ...state,
      hydrated,
      count: state.lines.reduce((n, l) => n + l.quantity, 0),
      subtotal: state.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0),
      add,
      replaceWith: (store, line) => update(() => addTo(EMPTY, store, line)),
      setQuantity: (key, quantity) =>
        update((s) => ({
          ...s,
          lines:
            quantity <= 0
              ? s.lines.filter((l) => l.key !== key)
              : s.lines.map((l) =>
                  l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l,
                ),
        })),
      remove: (key) => update((s) => ({ ...s, lines: s.lines.filter((l) => l.key !== key) })),
      clear: () => update(() => EMPTY),
    }),
    [state, hydrated, add, update],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart phải dùng bên trong <CartProvider>');
  return ctx;
}
