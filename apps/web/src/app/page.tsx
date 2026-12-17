import { StoreList } from '@/components/store-list';
import { WelcomeCard } from '@/components/welcome-card';
import { API_URL } from '@/lib/api';
import type { PublicStore } from '@/lib/types';

// Luôn lấy dữ liệu mới: trạng thái "đang mở" đổi theo giờ
export const dynamic = 'force-dynamic';

async function getStores(): Promise<PublicStore[] | null> {
  try {
    const res = await fetch(`${API_URL}/stores`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as PublicStore[]) : null;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const stores = await getStores();
  const openCount = stores?.filter((s) => s.isOpenNow).length ?? 0;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 py-8">
      <header>
        <h1 className="text-3xl font-bold">Đói lúc nửa đêm?</h1>
        <p className="mt-2 text-slate-400">
          {stores
            ? `${openCount} quán đang mở quanh bạn.`
            : 'Xem quán nào quanh bạn còn mở và đặt món ngay.'}
        </p>
      </header>

      <WelcomeCard />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Quán ăn đêm</h2>
        {stores ? (
          <StoreList stores={stores} />
        ) : (
          <p className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            Không kết nối được máy chủ. Kiểm tra API đã chạy chưa (pnpm dev).
          </p>
        )}
      </section>
    </main>
  );
}
