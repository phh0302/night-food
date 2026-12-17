'use client';

import { useAuth } from '@/lib/auth';

export default function AdminHome() {
  const { user } = useAuth();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-lantern-400 text-sm font-semibold tracking-widest uppercase">Quản trị</p>
      <h1 className="mt-2 text-2xl font-bold">Xin chào, {user?.name}</h1>
      <div className="bg-night-900 mt-6 rounded-2xl p-5 text-slate-400">
        Duyệt quán và thống kê sẽ làm ở giai đoạn 2.
      </div>
    </main>
  );
}
