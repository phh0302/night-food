'use client';

import { useAuth } from '@/lib/auth';

export default function MerchantHome() {
  const { user } = useAuth();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-lantern-400 text-sm font-semibold tracking-widest uppercase">Chủ quán</p>
      <h1 className="mt-2 text-2xl font-bold">Xin chào, {user?.name}</h1>
      <div className="bg-night-900 mt-6 rounded-2xl p-5 text-slate-400">
        Trang quản lý quán sẽ làm ở giai đoạn 2: thông tin quán, giờ mở cửa, menu, bật/tắt món.
      </div>
    </main>
  );
}
