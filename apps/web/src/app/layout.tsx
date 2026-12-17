import type { Metadata, Viewport } from 'next';
import { SiteHeader } from '@/components/site-header';
import { AuthProvider } from '@/lib/auth';
import { CartProvider } from '@/lib/cart';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Night Food – Đồ ăn đêm quanh bạn', template: '%s · Night Food' },
  description: 'Xem quán còn mở và đặt đồ ăn đêm.',
};

export const viewport: Viewport = {
  themeColor: '#0b1020',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-dvh">
        <AuthProvider>
          <CartProvider>
            <SiteHeader />
            {children}
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
