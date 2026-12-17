import { isOpenAt, localDayMinute, validateShifts, type Shift } from '@night-food/shared';

/** Tạo Date theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ máy chạy test */
const vn = (iso: string) => new Date(`${iso}+07:00`);
// 2026-12-14 là Thứ Hai (dayOfWeek = 1); 2026-12-19 Thứ Bảy; 2026-12-20 Chủ nhật
const everyDay = (open: number, close: number): Shift[] =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, openMinute: open, closeMinute: close }));

describe('localDayMinute', () => {
  it('tính theo giờ Việt Nam', () => {
    // 17:30 UTC Chủ nhật = 00:30 Thứ Hai ở VN
    expect(localDayMinute(new Date('2026-12-13T17:30:00Z'))).toEqual({ dayOfWeek: 1, minute: 30 });
  });
});

describe('isOpenAt', () => {
  const normal = everyDay(18 * 60, 23 * 60 + 30); // 18:00 → 23:30
  const overnight = everyDay(20 * 60, 3 * 60); // 20:00 → 03:00

  it('ca thường: trong giờ thì mở', () => {
    expect(isOpenAt(normal, vn('2026-12-14T19:00:00'))).toBe(true);
  });
  it('ca thường: trước giờ mở và sau giờ đóng thì đóng', () => {
    expect(isOpenAt(normal, vn('2026-12-14T17:59:00'))).toBe(false);
    expect(isOpenAt(normal, vn('2026-12-14T23:45:00'))).toBe(false);
  });
  it('đúng phút mở thì mở, đúng phút đóng thì đã đóng', () => {
    expect(isOpenAt(normal, vn('2026-12-14T18:00:00'))).toBe(true);
    expect(isOpenAt(normal, vn('2026-12-14T23:30:00'))).toBe(false);
  });
  it('ca qua đêm: phần trước nửa đêm', () => {
    expect(isOpenAt(overnight, vn('2026-12-14T22:00:00'))).toBe(true);
  });
  it('ca qua đêm: phần sau nửa đêm (ca bắt đầu từ hôm trước)', () => {
    expect(isOpenAt(overnight, vn('2026-12-15T01:30:00'))).toBe(true);
    expect(isOpenAt(overnight, vn('2026-12-15T03:00:00'))).toBe(false);
  });
  it('ca qua đêm: đúng 00:00 vẫn mở', () => {
    expect(isOpenAt(overnight, vn('2026-12-15T00:00:00'))).toBe(true);
  });
  it('ca qua đêm: buổi trưa thì đóng', () => {
    expect(isOpenAt(overnight, vn('2026-12-15T12:00:00'))).toBe(false);
  });
  it('ca tối Thứ 7 kéo sang sáng Chủ nhật', () => {
    const satOnly: Shift[] = [{ dayOfWeek: 6, openMinute: 22 * 60, closeMinute: 4 * 60 }];
    expect(isOpenAt(satOnly, vn('2026-12-19T23:00:00'))).toBe(true); // Thứ 7
    expect(isOpenAt(satOnly, vn('2026-12-20T02:00:00'))).toBe(true); // rạng sáng CN
    expect(isOpenAt(satOnly, vn('2026-12-20T23:00:00'))).toBe(false); // tối CN
  });
  it('nghỉ một ngày: ca Thứ 2 không có thì Thứ 2 đóng, nhưng rạng sáng Thứ 2 vẫn mở nhờ ca CN', () => {
    const noMonday = everyDay(20 * 60, 3 * 60).filter((s) => s.dayOfWeek !== 1);
    expect(isOpenAt(noMonday, vn('2026-12-14T01:00:00'))).toBe(true);
    expect(isOpenAt(noMonday, vn('2026-12-14T21:00:00'))).toBe(false);
  });
  it('nhiều ca trong ngày (nghỉ giữa ca)', () => {
    const split: Shift[] = [
      { dayOfWeek: 1, openMinute: 6 * 60, closeMinute: 10 * 60 },
      { dayOfWeek: 1, openMinute: 21 * 60, closeMinute: 2 * 60 },
    ];
    expect(isOpenAt(split, vn('2026-12-14T07:00:00'))).toBe(true);
    expect(isOpenAt(split, vn('2026-12-14T15:00:00'))).toBe(false);
    expect(isOpenAt(split, vn('2026-12-15T01:00:00'))).toBe(true);
  });
  it('không có ca nào thì luôn đóng', () => {
    expect(isOpenAt([], vn('2026-12-14T20:00:00'))).toBe(false);
  });
});

describe('validateShifts', () => {
  it('chấp nhận lịch hợp lệ, kể cả ca qua đêm mỗi ngày', () => {
    expect(validateShifts(everyDay(20 * 60, 3 * 60))).toBeNull();
  });
  it('từ chối giờ mở = giờ đóng', () => {
    expect(validateShifts([{ dayOfWeek: 1, openMinute: 600, closeMinute: 600 }])).toMatch(
      /không được trùng/,
    );
  });
  it('từ chối 2 ca chồng nhau trong ngày', () => {
    expect(
      validateShifts([
        { dayOfWeek: 1, openMinute: 18 * 60, closeMinute: 22 * 60 },
        { dayOfWeek: 1, openMinute: 21 * 60, closeMinute: 23 * 60 },
      ]),
    ).toMatch(/chồng/);
  });
  it('từ chối ca qua đêm đè lên ca sáng hôm sau', () => {
    expect(
      validateShifts([
        { dayOfWeek: 1, openMinute: 22 * 60, closeMinute: 7 * 60 },
        { dayOfWeek: 2, openMinute: 6 * 60, closeMinute: 10 * 60 },
      ]),
    ).toMatch(/chồng/);
  });
  it('từ chối ca Thứ 7 qua đêm đè lên ca Chủ nhật', () => {
    expect(
      validateShifts([
        { dayOfWeek: 6, openMinute: 22 * 60, closeMinute: 5 * 60 },
        { dayOfWeek: 0, openMinute: 4 * 60, closeMinute: 8 * 60 },
      ]),
    ).toMatch(/chồng/);
  });
  it('từ chối giờ ngoài khoảng', () => {
    expect(validateShifts([{ dayOfWeek: 7, openMinute: 0, closeMinute: 60 }])).not.toBeNull();
    expect(validateShifts([{ dayOfWeek: 1, openMinute: 0, closeMinute: 1440 }])).not.toBeNull();
  });
});
