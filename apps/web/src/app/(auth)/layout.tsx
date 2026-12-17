import { Suspense } from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-sm flex-col px-5 py-10">
      <Suspense>{children}</Suspense>
    </main>
  );
}
