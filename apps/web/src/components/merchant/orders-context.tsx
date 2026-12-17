'use client';

import { FINAL_ORDER_STATUSES, type OrderStatus } from '@night-food/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, patchJson } from '@/lib/api';
import { chimeReady, playChime, unlockChime } from '@/lib/chime';
import { useRealtime } from '@/lib/socket';
import type { MerchantOrder } from '@/lib/types';
import { useMerchantStore } from './store-context';

const SOUND_KEY = 'nf_merchant_sound';
const RING_EVERY_MS = 5_000;

interface Ctx {
  orders: MerchantOrder[];
  loading: boolean;
  error: string | null;
  pendingCount: number;
  connected: boolean;
  soundOn: boolean;
  /** Bật chuông, phải gọi trong lúc người dùng bấm */
  enableSound: () => void;
  disableSound: () => void;
  setStatus: (id: string, status: OrderStatus, reason?: string) => Promise<void>;
  reload: () => Promise<void>;
}

const OrdersContext = createContext<Ctx | null>(null);

/**
 * Giữ danh sách đơn đang xử lý của quán, cập nhật realtime và rung chuông khi có đơn chờ.
 * Đặt ở layout /merchant để đang ở tab nào (menu, giờ mở cửa…) cũng nghe chuông.
 */
export function MerchantOrdersProvider({ children }: { children: React.ReactNode }) {
  const { store } = useMerchantStore();
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const baseTitle = useRef<string | null>(null);

  const reload = useCallback(async () => {
    if (!store) return;
    try {
      setOrders(await api<MerchantOrder[]>('/merchant/orders?scope=active'));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được đơn');
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const upsert = useCallback((o: MerchantOrder) => {
    setOrders((list) => {
      const rest = list.filter((x) => x.id !== o.id);
      if (FINAL_ORDER_STATUSES.includes(o.status)) return rest; // đơn đã kết thúc: bỏ khỏi danh sách
      return [...rest, o].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  useRealtime({
    onReady: () => {
      setConnected(true);
      void reload(); // kết nối lại sau khi rớt mạng: tải lại để không sót đơn
    },
    onDisconnect: () => setConnected(false),
    onOrderNew: (o) => {
      upsert(o as MerchantOrder);
      playChime();
    },
    onOrderUpdated: (o) => upsert(o as MerchantOrder),
  });

  // Nhớ lựa chọn bật chuông; lần chạm đầu tiên vào trang sẽ mở khoá âm thanh
  useEffect(() => {
    let wanted = false;
    try {
      wanted = localStorage.getItem(SOUND_KEY) === '1';
    } catch {
      /* bỏ qua */
    }
    if (!wanted) return;
    const unlock = () => setSoundOn(unlockChime());
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;

  // Còn đơn chờ thì nhắc lại mỗi 5 giây cho tới khi quán xử lý
  useEffect(() => {
    if (!soundOn || pendingCount === 0) return;
    const t = setInterval(() => chimeReady() && playChime(), RING_EVERY_MS);
    return () => clearInterval(t);
  }, [soundOn, pendingCount]);

  // Hiện số đơn chờ trên tiêu đề tab
  useEffect(() => {
    baseTitle.current ??= document.title.replace(/^\(\d+\) /, '');
    document.title = pendingCount ? `(${pendingCount}) Đơn mới · Night Food` : baseTitle.current;
  }, [pendingCount]);
  useEffect(() => () => void (baseTitle.current && (document.title = baseTitle.current)), []);

  const value = useMemo<Ctx>(
    () => ({
      orders,
      loading,
      error,
      pendingCount,
      connected,
      soundOn,
      enableSound: () => {
        const ok = unlockChime();
        setSoundOn(ok);
        if (ok) {
          playChime();
          try {
            localStorage.setItem(SOUND_KEY, '1');
          } catch {
            /* bỏ qua */
          }
        }
      },
      disableSound: () => {
        setSoundOn(false);
        try {
          localStorage.removeItem(SOUND_KEY);
        } catch {
          /* bỏ qua */
        }
      },
      setStatus: async (id, status, reason) => {
        upsert(await patchJson<MerchantOrder>(`/merchant/orders/${id}/status`, { status, reason }));
      },
      reload,
    }),
    [orders, loading, error, pendingCount, connected, soundOn, upsert, reload],
  );

  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>;
}

export function useMerchantOrders(): Ctx {
  const ctx = useContext(OrdersContext);
  if (!ctx) throw new Error('useMerchantOrders phải nằm trong MerchantOrdersProvider');
  return ctx;
}
