import { APP_TIMEZONE } from './constants';

/**
 * Một ca mở cửa. dayOfWeek: 0 = Chủ nhật ... 6 = Thứ bảy, là ngày BẮT ĐẦU ca.
 * Phút tính từ 00:00 (0–1439). closeMinute < openMinute = ca qua nửa đêm.
 */
export interface Shift {
  dayOfWeek: number;
  openMinute: number;
  closeMinute: number;
}

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = MINUTES_PER_DAY * 7;

export const DAY_LABEL_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export const isOvernight = (s: Pick<Shift, 'openMinute' | 'closeMinute'>) =>
  s.closeMinute < s.openMinute;

/** Đổi phút trong ngày sang "HH:mm" */
export function minuteToTime(m: number): string {
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Đổi "HH:mm" sang phút trong ngày; trả null nếu sai định dạng */
export function timeToMinute(t: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Ngày trong tuần + phút trong ngày theo múi giờ Việt Nam (không phụ thuộc múi giờ máy chủ) */
export function localDayMinute(date: Date, timeZone = APP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { dayOfWeek, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** Khoảng [start, end) của ca tính theo phút trong tuần (end có thể vượt 1 tuần) */
function shiftRange(s: Shift): [number, number] {
  const start = s.dayOfWeek * MINUTES_PER_DAY + s.openMinute;
  const length = isOvernight(s)
    ? MINUTES_PER_DAY - s.openMinute + s.closeMinute
    : s.closeMinute - s.openMinute;
  return [start, start + length];
}

/** Quán có đang mở vào thời điểm `date` không (giờ mở tính vào, giờ đóng không tính) */
export function isOpenAt(shifts: Shift[], date: Date, timeZone = APP_TIMEZONE): boolean {
  const { dayOfWeek, minute } = localDayMinute(date, timeZone);
  const now = dayOfWeek * MINUTES_PER_DAY + minute;
  return shifts.some((s) => {
    const [start, end] = shiftRange(s);
    // Ca tối Thứ 7 kéo sang sáng Chủ nhật: so thêm với "now + 1 tuần"
    return (
      (now >= start && now < end) ||
      (now + MINUTES_PER_WEEK >= start && now + MINUTES_PER_WEEK < end)
    );
  });
}

/** Kiểm tra danh sách ca hợp lệ; trả về thông báo lỗi đầu tiên hoặc null */
export function validateShifts(shifts: Shift[]): string | null {
  for (const s of shifts) {
    if (!Number.isInteger(s.dayOfWeek) || s.dayOfWeek < 0 || s.dayOfWeek > 6) {
      return 'Ngày trong tuần không hợp lệ';
    }
    for (const m of [s.openMinute, s.closeMinute]) {
      if (!Number.isInteger(m) || m < 0 || m >= MINUTES_PER_DAY) return 'Giờ không hợp lệ';
    }
    if (s.openMinute === s.closeMinute) {
      return `${DAY_LABEL_VI[s.dayOfWeek]}: giờ mở và giờ đóng không được trùng nhau`;
    }
  }

  // Trải các ca lên trục thời gian của 2 tuần để bắt cả trường hợp chồng nhau qua Chủ nhật
  const ranges = shifts.flatMap((s) => {
    const [a, b] = shiftRange(s);
    return [
      { a, b, s },
      { a: a + MINUTES_PER_WEEK, b: b + MINUTES_PER_WEEK, s },
    ];
  });
  ranges.sort((x, y) => x.a - y.a);
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i].a < ranges[i - 1].b && ranges[i].s !== ranges[i - 1].s) {
      const s = ranges[i].s;
      return `${DAY_LABEL_VI[s.dayOfWeek]}: ca ${minuteToTime(s.openMinute)}–${minuteToTime(
        s.closeMinute,
      )} bị chồng lên ca khác`;
    }
  }
  return null;
}
