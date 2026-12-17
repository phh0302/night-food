import { buildQuote, type PricingItem, type PricingStore } from './pricing';

const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [
  { dayOfWeek: d, openMinute: 0, closeMinute: 720 },
  { dayOfWeek: d, openMinute: 720, closeMinute: 0 },
]);
const NOW = new Date('2026-12-14T20:00:00+07:00');

const store: PricingStore = {
  fulfillment: 'both',
  isAcceptingOrders: true,
  status: 'approved',
  deliveryFee: 15000,
  deliveryRadiusKm: 3,
  minOrder: 30000,
  lat: 10.7769,
  lng: 106.7009,
  hours: ALL_DAY,
};

const noodle: PricingItem = {
  id: 'mi',
  name: 'Mì cay',
  price: 40000,
  isAvailable: true,
  optionGroups: [
    {
      id: 'g-size',
      name: 'Size',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: 'vua', name: 'Vừa', extraPrice: 0, isAvailable: true },
        { id: 'lon', name: 'Lớn', extraPrice: 10000, isAvailable: true },
      ],
    },
    {
      id: 'g-top',
      name: 'Topping',
      minSelect: 0,
      maxSelect: 2,
      options: [
        { id: 'trung', name: 'Trứng', extraPrice: 5000, isAvailable: true },
        { id: 'xx', name: 'Xúc xích', extraPrice: 8000, isAvailable: true },
        { id: 'pm', name: 'Phô mai', extraPrice: 12000, isAvailable: false },
      ],
    },
  ],
};
const tea: PricingItem = {
  id: 'tra',
  name: 'Trà đá',
  price: 3000,
  isAvailable: true,
  optionGroups: [],
};
const items = [noodle, tea];
// Cách quán khoảng 1 km
const NEAR = { lat: 10.7859, lng: 106.7009 };

describe('buildQuote', () => {
  it('tính đúng tiền món + tuỳ chọn + phí giao', () => {
    const q = buildQuote(
      store,
      items,
      {
        fulfillment: 'delivery',
        ...NEAR,
        items: [
          { menuItemId: 'mi', quantity: 2, optionIds: ['lon', 'trung'] },
          { menuItemId: 'tra', quantity: 3, optionIds: [] },
        ],
      },
      NOW,
    );
    expect(q.problems).toEqual([]);
    expect(q.lines[0]).toMatchObject({ unitPrice: 55000, lineTotal: 110000 });
    expect(q.lines[0].options).toEqual([
      { group: 'Size', option: 'Lớn', extraPrice: 10000 },
      { group: 'Topping', option: 'Trứng', extraPrice: 5000 },
    ]);
    expect(q).toMatchObject({ subtotal: 119000, deliveryFee: 15000, total: 134000 });
    expect(q.distanceKm).toBeCloseTo(1, 0);
  });

  it('tự lấy thì không tính phí giao, không cần vị trí', () => {
    const q = buildQuote(
      store,
      items,
      { fulfillment: 'pickup', items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua'] }] },
      NOW,
    );
    expect(q).toMatchObject({ deliveryFee: 0, total: 40000, problems: [] });
  });

  it('bắt buộc chọn nhóm có min ≥ 1', () => {
    const q = buildQuote(
      store,
      items,
      { fulfillment: 'pickup', items: [{ menuItemId: 'mi', quantity: 1, optionIds: [] }] },
      NOW,
    );
    expect(q.problems).toContain('"Mì cay": vui lòng chọn Size');
  });

  it('chặn chọn quá số tối đa', () => {
    const q = buildQuote(
      store,
      items,
      {
        fulfillment: 'pickup',
        items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua', 'lon'] }],
      },
      NOW,
    );
    expect(q.problems[0]).toMatch(/tối đa 1/);
  });

  it('chặn tuỳ chọn đã hết và tuỳ chọn lạ', () => {
    const outOfStock = buildQuote(
      store,
      items,
      {
        fulfillment: 'pickup',
        items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua', 'pm'] }],
      },
      NOW,
    );
    expect(outOfStock.problems[0]).toMatch(/Phô mai.*đã hết/);
    const unknown = buildQuote(
      store,
      items,
      {
        fulfillment: 'pickup',
        items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua', 'la-hoac'] }],
      },
      NOW,
    );
    expect(unknown.problems[0]).toMatch(/chọn lại/);
  });

  it('món hết hoặc bị xoá', () => {
    const q = buildQuote(
      store,
      [noodle, { ...tea, isAvailable: false }],
      {
        fulfillment: 'pickup',
        items: [
          { menuItemId: 'mi', quantity: 1, optionIds: ['vua'] },
          { menuItemId: 'tra', quantity: 1, optionIds: [] },
          { menuItemId: 'da-xoa', quantity: 1, optionIds: [] },
        ],
      },
      NOW,
    );
    expect(q.problems).toEqual(
      expect.arrayContaining([
        '"Trà đá" đã hết món',
        expect.stringMatching(/không còn trong menu/),
      ]),
    );
    expect(q.lines[2].problem).toBeDefined();
  });

  it('chưa đủ đơn tối thiểu', () => {
    const q = buildQuote(
      store,
      items,
      { fulfillment: 'pickup', items: [{ menuItemId: 'tra', quantity: 2, optionIds: [] }] },
      NOW,
    );
    expect(q.problems).toContain('Đơn tối thiểu 30.000đ, còn thiếu 24.000đ');
  });

  it('ngoài bán kính giao', () => {
    const q = buildQuote(
      store,
      items,
      {
        fulfillment: 'delivery',
        lat: 10.85,
        lng: 106.7009,
        items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua'] }],
      },
      NOW,
    );
    expect(q.problems[0]).toMatch(/cách quán 8\.\d km, quán chỉ giao trong 3 km/);
  });

  it('giao hàng mà chưa chọn vị trí', () => {
    const q = buildQuote(
      store,
      items,
      { fulfillment: 'delivery', items: [{ menuItemId: 'mi', quantity: 1, optionIds: ['vua'] }] },
      NOW,
    );
    expect(q.problems).toContain('Vui lòng chọn vị trí giao hàng');
  });

  it('quán đóng cửa / tạm ngưng / không hỗ trợ hình thức', () => {
    const line = { menuItemId: 'mi', quantity: 1, optionIds: ['vua'] };
    expect(
      buildQuote({ ...store, hours: [] }, items, { fulfillment: 'pickup', items: [line] }, NOW)
        .problems[0],
    ).toMatch(/đã đóng cửa/);
    expect(
      buildQuote(
        { ...store, isAcceptingOrders: false },
        items,
        { fulfillment: 'pickup', items: [line] },
        NOW,
      ).problems[0],
    ).toMatch(/tạm ngưng/);
    expect(
      buildQuote(
        { ...store, fulfillment: 'pickup' },
        items,
        { fulfillment: 'delivery', ...NEAR, items: [line] },
        NOW,
      ).problems[0],
    ).toMatch(/không giao hàng/);
  });
});
