'use client';

import { createContext, useContext } from 'react';
import { useApiData } from '@/lib/use-api';
import type { MerchantStore } from '@/lib/types';
import { Spinner } from '../ui';

interface Ctx {
  store: MerchantStore | null;
  setStore: (s: MerchantStore) => void;
}

const StoreContext = createContext<Ctx | null>(null);

/** Tải quán của chủ quán một lần, dùng chung cho mọi tab trong /merchant */
export function MerchantStoreProvider({ children }: { children: React.ReactNode }) {
  const { data, setData, error, loading, reload } = useApiData<{ store: MerchantStore | null }>(
    '/merchant/store',
  );

  if (loading && !data) return <Spinner />;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-md p-6 text-center text-rose-300">
        {error}{' '}
        <button className="text-lantern-400 underline" onClick={() => void reload()}>
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <StoreContext.Provider
      value={{ store: data?.store ?? null, setStore: (store) => setData({ store }) }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useMerchantStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useMerchantStore phải nằm trong MerchantStoreProvider');
  return ctx;
}
