import type { OrderStatus, Shift, StoreFulfillment, StoreStatus } from '@night-food/shared';

export interface MerchantStore {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  coverImageUrl: string | null;
  fulfillment: StoreFulfillment;
  deliveryRadiusKm: number;
  deliveryFee: number;
  minOrder: number;
  status: StoreStatus;
  isAcceptingOrders: boolean;
  hours: Shift[];
  isOpenNow: boolean;
}

export type StoreInput = Pick<
  MerchantStore,
  | 'name'
  | 'description'
  | 'address'
  | 'lat'
  | 'lng'
  | 'phone'
  | 'fulfillment'
  | 'deliveryRadiusKm'
  | 'deliveryFee'
  | 'minOrder'
>;

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface MenuOption {
  id?: string;
  name: string;
  extraPrice: number;
  isAvailable?: boolean;
}

export interface OptionGroup {
  id?: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
}

export interface MenuItem {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  sortOrder: number;
  optionGroups: OptionGroup[];
}

export interface MenuData {
  categories: Category[];
  items: MenuItem[];
}

export interface AdminStoreRow {
  id: string;
  name: string;
  slug: string;
  address: string;
  phone: string;
  status: StoreStatus;
  createdAt: string;
  ownerName: string;
  ownerPhone: string;
  menuItemCount: number;
}

export type PublicStore = Omit<MerchantStore, 'status'> & { distanceKm?: number | null };

export interface PublicStoreDetail extends PublicStore {
  categories: Category[];
  menuItems: MenuItem[];
}

export interface OptionSnapshot {
  group: string;
  option: string;
  extraPrice: number;
}

export interface QuoteLine {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  options: OptionSnapshot[];
  lineTotal: number;
  problem?: string;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  distanceKm: number | null;
  problems: string[];
}

export interface OrderDetail {
  id: string;
  code: string;
  status: OrderStatus;
  fulfillment: 'delivery' | 'pickup';
  deliveryAddress: string | null;
  customerName: string;
  customerPhone: string;
  note: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'cod' | 'bank_transfer';
  cancelReason: string | null;
  createdAt: string;
  store: { id: string; name: string; slug: string; phone: string; address: string };
  items: {
    id: string;
    nameSnapshot: string;
    priceSnapshot: number;
    quantity: number;
    optionsSnapshot: OptionSnapshot[];
    lineTotal: number;
  }[];
  statusLogs: {
    id: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    createdAt: string;
  }[];
}

export interface OrderSummary {
  id: string;
  code: string;
  status: OrderStatus;
  fulfillment: 'delivery' | 'pickup';
  total: number;
  createdAt: string;
  itemCount: number;
  summary: string;
  store: { name: string; slug: string };
}

/** Đơn ở màn hình của quán (khớp với dữ liệu realtime) */
export interface MerchantOrder {
  id: string;
  code: string;
  status: OrderStatus;
  fulfillment: 'delivery' | 'pickup';
  customerName: string;
  customerPhone: string;
  deliveryAddress: string | null;
  lat: number | null;
  lng: number | null;
  note: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  cancelReason: string | null;
  createdAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  items: { id: string; name: string; quantity: number; options: string[]; lineTotal: number }[];
}
