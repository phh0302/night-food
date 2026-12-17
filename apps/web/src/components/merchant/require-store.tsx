'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { MerchantStore } from '@/lib/types';
import { Spinner } from '../ui';
import { useMerchantStore } from './store-context';

/** Các tab con cần quán đã tạo; chưa có thì quay về /merchant để tạo */
export function RequireStore({
  children,
}: {
  children: (store: MerchantStore) => React.ReactNode;
}) {
  const { store } = useMerchantStore();
  const router = useRouter();
  useEffect(() => {
    if (!store) router.replace('/merchant');
  }, [store, router]);
  return store ? <>{children(store)}</> : <Spinner />;
}
