export const UserRole = {
  CUSTOMER: 'customer',
  MERCHANT: 'merchant',
  ADMIN: 'admin',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const StoreStatus = {
  PENDING: 'pending',
  APPROVED: 'approved',
  SUSPENDED: 'suspended',
} as const;
export type StoreStatus = (typeof StoreStatus)[keyof typeof StoreStatus];

/** Quán hỗ trợ hình thức nào */
export const StoreFulfillment = {
  DELIVERY: 'delivery',
  PICKUP: 'pickup',
  BOTH: 'both',
} as const;
export type StoreFulfillment = (typeof StoreFulfillment)[keyof typeof StoreFulfillment];

/** Khách chọn hình thức nào cho một đơn */
export const OrderFulfillment = {
  DELIVERY: 'delivery',
  PICKUP: 'pickup',
} as const;
export type OrderFulfillment = (typeof OrderFulfillment)[keyof typeof OrderFulfillment];

export const PaymentMethod = {
  COD: 'cod',
  BANK_TRANSFER: 'bank_transfer',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  UNPAID: 'unpaid',
  PAID: 'paid',
  REFUNDED: 'refunded',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];
