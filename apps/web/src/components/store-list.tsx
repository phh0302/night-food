import { isOvernight, localDayMinute, minuteToTime } from '@night-food/shared';
import { formatVnd } from '@/lib/format';
import type { PublicStore } from '@/lib/types';

function todayHours(s: PublicStore): string {
  const today = localDayMinute(new Date()).dayOfWeek;
  const shifts = s.hours.filter((h) => h.dayOfWeek === today);
  if (!shifts.length) return 'Hôm nay nghỉ';
  return shifts
    .map(
      (h) =>
        `${minuteToTime(h.openMinute)}–${minuteToTime(h.closeMinute)}${isOvernight(h) ? ' 🌙' : ''}`,
    )
    .join(', ');
}

const FULFILLMENT_LABEL = { both: 'Giao & tự lấy', delivery: 'Giao tận nơi', pickup: 'Tự đến lấy' };

/** Danh sách quán công khai (bản đơn giản; giai đoạn 3 thêm lọc theo khoảng cách và trang menu) */
export function StoreList({ stores }: { stores: PublicStore[] }) {
  if (!stores.length) {
    return <p className="text-slate-400">Chưa có quán nào. Quay lại sau nhé!</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {stores.map((s) => (
        <li
          key={s.id}
          className={`bg-night-900 rounded-2xl p-4 ${s.isOpenNow ? '' : 'opacity-60'}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-semibold">{s.name}</h3>
              <p className="truncate text-sm text-slate-400">{s.address}</p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                s.isOpenNow ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700 text-slate-300'
              }`}
            >
              {s.isOpenNow ? 'Đang mở' : 'Đã đóng'}
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            🕒 {todayHours(s)} · {FULFILLMENT_LABEL[s.fulfillment]}
            {s.fulfillment !== 'pickup' && ` · ship ${formatVnd(s.deliveryFee)}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
