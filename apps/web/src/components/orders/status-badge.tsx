import { ORDER_STATUS_LABEL_VI, type OrderStatus } from '@night-food/shared';

const TONE: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-500/15 text-amber-200',
  ACCEPTED: 'bg-sky-500/15 text-sky-200',
  PREPARING: 'bg-sky-500/15 text-sky-200',
  READY: 'bg-emerald-500/15 text-emerald-200',
  DELIVERING: 'bg-emerald-500/15 text-emerald-200',
  COMPLETED: 'bg-slate-600/40 text-slate-200',
  REJECTED: 'bg-rose-500/15 text-rose-200',
  CANCELLED: 'bg-rose-500/15 text-rose-200',
  EXPIRED: 'bg-rose-500/15 text-rose-200',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONE[status]}`}
    >
      {ORDER_STATUS_LABEL_VI[status]}
    </span>
  );
}
