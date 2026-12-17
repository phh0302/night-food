import Link from 'next/link';

export default function StoreNotFound() {
  return (
    <main className="mx-auto max-w-md px-5 py-16 text-center">
      <p className="text-4xl">🍜</p>
      <h1 className="mt-3 text-xl font-bold">Không tìm thấy quán</h1>
      <p className="mt-2 text-slate-400">Quán có thể đã đổi tên hoặc tạm ngưng hoạt động.</p>
      <Link href="/" className="text-lantern-400 mt-6 inline-block">
        ← Xem các quán khác
      </Link>
    </main>
  );
}
