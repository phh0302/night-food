import { ORDER_STATUS_LABEL_VI, OrderStatus } from '@night-food/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function getApiStatus(): Promise<'ok' | 'down'> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    return res.ok ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}

export default async function HomePage() {
  const apiStatus = await getApiStatus();

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 py-12">
      <header>
        <p className="text-lantern-400 text-sm font-semibold tracking-widest uppercase">
          Night Food
        </p>
        <h1 className="mt-2 text-3xl font-bold">Đói lúc nửa đêm?</h1>
        <p className="mt-2 text-slate-400">
          Xem quán nào quanh bạn còn mở và đặt món ngay. Trang này là khung giai đoạn 0.
        </p>
      </header>

      <section className="bg-night-900 rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-slate-300">Trạng thái hệ thống</h2>
        <p className="mt-3 flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${apiStatus === 'ok' ? 'bg-emerald-400' : 'bg-rose-500'}`}
          />
          API: {apiStatus === 'ok' ? 'đang chạy' : 'chưa kết nối được'}
        </p>
      </section>

      <section className="bg-night-900 rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-slate-300">
          Trạng thái đơn (lấy từ package shared)
        </h2>
        <ul className="mt-3 space-y-1 text-sm text-slate-400">
          {Object.values(OrderStatus).map((s) => (
            <li key={s}>
              <code className="text-lantern-400">{s}</code> – {ORDER_STATUS_LABEL_VI[s]}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
