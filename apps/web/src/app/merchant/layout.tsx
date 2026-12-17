import { RequireRole } from '@/components/require-role';

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole role="merchant">{children}</RequireRole>;
}
