'use client';

import { useState } from 'react';
import { Card, FormError, GhostButton, Spinner } from '@/components/ui';
import { patchJson } from '@/lib/api';
import type { AdminStoreRow } from '@/lib/types';
import { useApiData } from '@/lib/use-api';

type Status = AdminStoreRow['status'];

const TABS: { status: Status; label: string }[] = [
  { status: 'pending', label: 'Chờ duyệt' },
  { status: 'approved', label: 'Đang hoạt động' },
  { status: 'suspended', label: 'Tạm khoá' },
];

const ACTIONS: Record<Status, { to: Status; label: string; cls: string }[]> = {
  pending: [
    { to: 'approved', label: 'Duyệt', cls: 'bg-emerald-500 text-night-950 font-semibold' },
    { to: 'suspended', label: 'Từ chối', cls: 'border border-rose-500/40 text-rose-300' },
  ],
  approved: [
    { to: 'suspended', label: 'Tạm khoá', cls: 'border border-rose-500/40 text-rose-300' },
  ],
  suspended: [
    { to: 'approved', label: 'Mở lại', cls: 'border border-emerald-500/40 text-emerald-300' },
  ],
};

const dateFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export default function AdminHome() {
  const { data, setData, loading, error } = useApiData<AdminStoreRow[]>('/admin/stores');
  const [tab, setTab] = useState<Status>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading && !data) return <Spinner />;
  if (!data) return <FormError message={error} />;

  async function setStatus(row: AdminStoreRow, status: Status) {
    setBusy(row.id);
    setActionError(null);
    try {
      await patchJson(`/admin/stores/${row.id}/status`, { status });
      setData(data!.map((s) => (s.id === row.id ? { ...s, status } : s)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không cập nhật được');
    } finally {
      setBusy(null);
    }
  }

  const rows = data.filter((s) => s.status === tab);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">Quản lý quán</h1>

      <div role="tablist" className="flex gap-2 overflow-x-auto">
        {TABS.map((t) => {
          const count = data.filter((s) => s.status === t.status).length;
          return (
            <button
              key={t.status}
              role="tab"
              aria-selected={tab === t.status}
              onClick={() => setTab(t.status)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm ${
                tab === t.status
                  ? 'bg-lantern-500 text-night-950 font-semibold'
                  : 'bg-night-800 text-slate-300'
              }`}
            >
              {t.label} ({count})
            </button>
          );
        })}
      </div>

      <FormError message={actionError} />

      {rows.length === 0 && (
        <Card className="text-center text-slate-400">Không có quán nào ở mục này.</Card>
      )}

      {rows.map((s) => (
        <Card key={s.id} className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">{s.name}</h2>
            <p className="text-sm text-slate-400">{s.address}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-slate-500">Chủ quán</dt>
            <dd>
              {s.ownerName} · {s.ownerPhone}
            </dd>
            <dt className="text-slate-500">SĐT quán</dt>
            <dd>{s.phone}</dd>
            <dt className="text-slate-500">Số món</dt>
            <dd className={s.menuItemCount === 0 ? 'text-amber-300' : ''}>
              {s.menuItemCount === 0 ? 'Chưa có món' : s.menuItemCount}
            </dd>
            <dt className="text-slate-500">Đăng ký lúc</dt>
            <dd>{dateFmt.format(new Date(s.createdAt))}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            {ACTIONS[s.status].map((a) => (
              <GhostButton
                key={a.to}
                disabled={busy === s.id}
                onClick={() => void setStatus(s, a.to)}
                className={`!border-0 px-4 ${a.cls}`}
              >
                {a.label}
              </GhostButton>
            ))}
          </div>
        </Card>
      ))}
    </main>
  );
}
