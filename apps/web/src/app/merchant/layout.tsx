import { RequireRole } from '@/components/require-role';
import { MerchantNav } from '@/components/merchant/merchant-nav';
import { MerchantOrdersProvider } from '@/components/merchant/orders-context';
import { MerchantStoreProvider } from '@/components/merchant/store-context';

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="merchant">
      <MerchantStoreProvider>
        <MerchantOrdersProvider>
          <MerchantNav />
          <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
        </MerchantOrdersProvider>
      </MerchantStoreProvider>
    </RequireRole>
  );
}
