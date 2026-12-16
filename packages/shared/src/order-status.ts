import { OrderFulfillment, UserRole } from './enums';

export const OrderStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  PREPARING: 'PREPARING',
  READY: 'READY',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

/** Ai được phép thực hiện một lần chuyển trạng thái. 'system' = job nền. */
export type StatusActor = UserRole | 'system';

interface Transition {
  to: OrderStatus;
  by: StatusActor[];
  /** Chỉ áp dụng cho một hình thức nhận hàng (nếu có) */
  fulfillment?: OrderFulfillment;
}

const T = OrderStatus;

/** Bảng chuyển trạng thái hợp lệ – nguồn sự thật duy nhất cho cả API và Web. */
export const ORDER_TRANSITIONS: Record<OrderStatus, Transition[]> = {
  [T.PENDING]: [
    { to: T.ACCEPTED, by: ['merchant'] },
    { to: T.REJECTED, by: ['merchant'] },
    { to: T.CANCELLED, by: ['customer'] },
    { to: T.EXPIRED, by: ['system'] },
  ],
  [T.ACCEPTED]: [{ to: T.PREPARING, by: ['merchant'] }],
  [T.PREPARING]: [
    { to: T.READY, by: ['merchant'], fulfillment: 'pickup' },
    { to: T.DELIVERING, by: ['merchant'], fulfillment: 'delivery' },
  ],
  [T.READY]: [{ to: T.COMPLETED, by: ['merchant'] }],
  [T.DELIVERING]: [{ to: T.COMPLETED, by: ['merchant'] }],
  [T.REJECTED]: [],
  [T.CANCELLED]: [],
  [T.EXPIRED]: [],
  [T.COMPLETED]: [],
};

export const FINAL_ORDER_STATUSES: OrderStatus[] = [
  T.REJECTED,
  T.CANCELLED,
  T.EXPIRED,
  T.COMPLETED,
];

export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  actor: StatusActor,
  fulfillment: OrderFulfillment,
): boolean {
  return ORDER_TRANSITIONS[from].some(
    (t) =>
      t.to === to &&
      t.by.includes(actor) &&
      (t.fulfillment === undefined || t.fulfillment === fulfillment),
  );
}

export const ORDER_STATUS_LABEL_VI: Record<OrderStatus, string> = {
  PENDING: 'Chờ quán xác nhận',
  ACCEPTED: 'Quán đã nhận đơn',
  REJECTED: 'Quán từ chối',
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Quán không phản hồi',
  PREPARING: 'Đang chuẩn bị',
  READY: 'Sẵn sàng, mời đến lấy',
  DELIVERING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
};
