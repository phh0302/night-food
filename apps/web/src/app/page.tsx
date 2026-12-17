import { WelcomeCard } from '@/components/welcome-card';
import { API_URL } from '@/lib/api';

async function getApiStatus(): Promise<{ api: boolean; db: boolean }> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    const body = (await res.json()) as { database?: string };
    return { api: res.ok, db: body.database === 'ok' };
  } catch {
    return { api: false, db: false };
  }
}

function Dot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={`h-2.5 w-2.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-rose-500'}`} />
      {label}: {ok ? 'đang chạy' : 'chưa kết nối được'}
    </p>
  );
}

export default async function HomePage() {
  const status = await getApiStatus();

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 py-10">
      <header>
        <h1 className="text-3xl font-bold">Đói lúc nửa đêm?</h1>
        <p className="mt-2 text-slate-400">Xem quán nào quanh bạn còn mở và đặt món ngay.</p>
      </header>

      <WelcomeCard />

      <section className="bg-night-900 flex flex-col gap-2 rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-slate-300">Trạng thái hệ thống</h2>
        <Dot ok={status.api} label="API" />
        <Dot ok={status.db} label="Database" />
      </section>
    </main>
  );
}
