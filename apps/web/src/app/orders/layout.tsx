import { Suspense } from 'react';
import { RequireRole } from '@/components/require-role';

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="customer">
      <Suspense>{children}</Suspense>
    </RequireRole>
  );
}
