import { isOvernight, localDayMinute, minuteToTime, type Shift } from '@night-food/shared';

/** Mô tả giờ mở cửa hôm nay: "Mở 24 giờ", "20:00–03:00 🌙", "Hôm nay nghỉ" */
export function describeToday(hours: Shift[], overnightMark = ' 🌙', now = new Date()): string {
  const today = localDayMinute(now).dayOfWeek;
  const shifts = hours.filter((h) => h.dayOfWeek === today);
  if (!shifts.length) return 'Hôm nay nghỉ';
  const minutes = shifts.reduce(
    (m, h) =>
      m + (isOvernight(h) ? 1440 - h.openMinute + h.closeMinute : h.closeMinute - h.openMinute),
    0,
  );
  if (minutes >= 1440) return 'Mở 24 giờ';
  return shifts
    .map(
      (h) =>
        `${minuteToTime(h.openMinute)}–${minuteToTime(h.closeMinute)}${isOvernight(h) ? overnightMark : ''}`,
    )
    .join(', ');
}
