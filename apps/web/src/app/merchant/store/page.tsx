'use client';

import { RequireStore } from '@/components/merchant/require-store';
import { StoreForm } from '@/components/merchant/store-form';
import { useMerchantStore } from '@/components/merchant/store-context';

export default function StoreInfoPage() {
  const { setStore } = useMerchantStore();
  return (
    <RequireStore>
      {(store) => (
        <div className="mx-auto max-w-lg">
          <h1 className="mb-6 text-2xl font-bold">Thông tin quán</h1>
          <StoreForm store={store} onSaved={setStore} />
        </div>
      )}
    </RequireStore>
  );
}
