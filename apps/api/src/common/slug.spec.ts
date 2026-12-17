import { slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Cháo Lòng Cô Lan', 'chao-long-co-lan'],
    ['Bánh Mì Chảo Chú Bảy', 'banh-mi-chao-chu-bay'],
    ['Đồ ăn đêm  -- Quận 1!!', 'do-an-dem-quan-1'],
    ['  Ốc   Đêm  ', 'oc-dem'],
  ])('%s → %s', (input, expected) => expect(slugify(input)).toBe(expected));
});
