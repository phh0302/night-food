export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** Số phút quán được phép không phản hồi trước khi đơn bị chuyển EXPIRED */
export const ORDER_ACCEPT_TIMEOUT_MINUTES = 5;

/** Tên room Socket.IO */
export const socketRooms = {
  store: (storeId: string) => `store:${storeId}`,
  order: (orderId: string) => `order:${orderId}`,
};

export const SocketEvents = {
  ORDER_NEW: 'order:new',
  ORDER_CANCELLED: 'order:cancelled',
  ORDER_STATUS_CHANGED: 'order:status_changed',
} as const;
