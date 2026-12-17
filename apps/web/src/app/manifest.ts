import type { MetadataRoute } from 'next';

/** Cho phép "Thêm vào màn hình chính" và chạy như app (PWA) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Night Food – Đồ ăn đêm',
    short_name: 'Night Food',
    description: 'Xem quán còn mở và đặt đồ ăn đêm quanh bạn.',
    lang: 'vi',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0b1020',
    theme_color: '#0b1020',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      { name: 'Đơn của quán', url: '/merchant/orders' },
      { name: 'Đơn hàng của tôi', url: '/orders' },
    ],
  };
}
