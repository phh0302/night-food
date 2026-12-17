/**
 * Tính tiền đơn hàng – hàm thuần, không đụng database, để dễ test.
 * Server LUÔN tự tính lại từ dữ liệu trong DB, không tin giá client gửi lên.
 */
import { distanceKm, formatDistance, formatVnd, isOpenAt, type Shift } from '@night-food/shared';
import type { OrderItemOptionSnapshot } from '../db/schema';

export interface PricingStore {
  fulfillment: 'delivery' | 'pickup' | 'both';
  isAcceptingOrders: boolean;
  status: 'pending' | 'approved' | 'suspended';
  deliveryFee: number;
  deliveryRadiusKm: number;
  minOrder: number;
  lat: number;
  lng: number;
  hours: Shift[];
}

export interface PricingItem {
  id: string;
  name: string;
  price: number;
  isAvailable: boolean;
  optionGroups: {
    id: string;
    name: string;
    minSelect: number;
    maxSelect: number;
    options: { id: string; name: string; extraPrice: number; isAvailable: boolean }[];
  }[];
}

export interface PricingInput {
  fulfillment: 'delivery' | 'pickup';
  items: { menuItemId: string; quantity: number; optionIds: string[] }[];
  lat?: number;
  lng?: number;
}

export interface QuoteLine {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  options: OrderItemOptionSnapshot[];
  lineTotal: number;
  /** Lý do dòng này không đặt được (nếu có) */
  problem?: string;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  distanceKm: number | null;
  /** Các lý do chưa đặt được đơn; rỗng nghĩa là đặt được */
  problems: string[];
}

function priceLine(item: PricingItem | undefined, line: PricingInput['items'][number]): QuoteLine {
  if (!item) {
    return {
      menuItemId: line.menuItemId,
      name: 'Món không còn trong menu',
      unitPrice: 0,
      quantity: line.quantity,
      options: [],
      lineTotal: 0,
      problem: 'Món này không còn trong menu, vui lòng xoá khỏi giỏ',
    };
  }

  const chosen = new Set(line.optionIds);
  const options: OrderItemOptionSnapshot[] = [];
  let problem: string | undefined = item.isAvailable ? undefined : `"${item.name}" đã hết món`;
  const knownIds = new Set<string>();

  for (const g of item.optionGroups) {
    const picked = g.options.filter((o) => chosen.has(o.id));
    g.options.forEach((o) => knownIds.add(o.id));
    for (const o of picked) {
      if (!o.isAvailable) problem ??= `"${item.name}": lựa chọn "${o.name}" đã hết`;
      options.push({ group: g.name, option: o.name, extraPrice: o.extraPrice });
    }
    if (picked.length < g.minSelect) {
      problem ??= `"${item.name}": vui lòng chọn ${g.name}`;
    }
    if (picked.length > g.maxSelect) {
      problem ??= `"${item.name}": ${g.name} chỉ được chọn tối đa ${g.maxSelect}`;
    }
  }
  if (line.optionIds.some((id) => !knownIds.has(id))) {
    problem ??= `"${item.name}": tuỳ chọn đã thay đổi, vui lòng chọn lại`;
  }

  const unitPrice = item.price + options.reduce((s, o) => s + o.extraPrice, 0);
  return {
    menuItemId: item.id,
    name: item.name,
    unitPrice,
    quantity: line.quantity,
    options,
    lineTotal: unitPrice * line.quantity,
    problem,
  };
}

export function buildQuote(
  store: PricingStore,
  items: PricingItem[],
  input: PricingInput,
  now = new Date(),
): Quote {
  const problems: string[] = [];
  const byId = new Map(items.map((i) => [i.id, i]));

  if (store.status !== 'approved') problems.push('Quán hiện không hoạt động');
  else if (!store.isAcceptingOrders) problems.push('Quán đang tạm ngưng nhận đơn');
  else if (!isOpenAt(store.hours, now))
    problems.push('Quán đã đóng cửa, hãy quay lại trong giờ mở cửa');

  if (input.fulfillment === 'delivery' && store.fulfillment === 'pickup') {
    problems.push('Quán chỉ bán mang về, không giao hàng');
  }
  if (input.fulfillment === 'pickup' && store.fulfillment === 'delivery') {
    problems.push('Quán chỉ giao hàng, không nhận tự đến lấy');
  }

  const lines = input.items.map((l) => priceLine(byId.get(l.menuItemId), l));
  for (const l of lines) if (l.problem) problems.push(l.problem);

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  if (subtotal < store.minOrder) {
    problems.push(
      `Đơn tối thiểu ${formatVnd(store.minOrder)}, còn thiếu ${formatVnd(store.minOrder - subtotal)}`,
    );
  }

  let distance: number | null = null;
  let deliveryFee = 0;
  if (input.fulfillment === 'delivery') {
    deliveryFee = store.deliveryFee;
    if (input.lat === undefined || input.lng === undefined) {
      problems.push('Vui lòng chọn vị trí giao hàng');
    } else {
      distance = distanceKm(store, { lat: input.lat, lng: input.lng });
      if (distance > store.deliveryRadiusKm) {
        problems.push(
          `Địa chỉ cách quán ${formatDistance(distance)}, quán chỉ giao trong ${store.deliveryRadiusKm} km`,
        );
      }
    }
  }

  return {
    lines,
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    distanceKm: distance === null ? null : Math.round(distance * 100) / 100,
    problems: [...new Set(problems)],
  };
}
