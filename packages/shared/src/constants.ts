export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** Số phút quán được phép không phản hồi trước khi đơn bị chuyển EXPIRED (mặc định) */
export const ORDER_ACCEPT_TIMEOUT_MINUTES = 5;

/** Tên room Socket.IO */
export const socketRooms = {
  /** Chủ quán: nhận đơn mới và mọi thay đổi đơn của quán */
  store: (storeId: string) => `store:${storeId}`,
  /** Khách: nhận thay đổi của các đơn mình đã đặt */
  user: (userId: string) => `user:${userId}`,
};

export const SocketEvents = {
  /** Gửi cho quán khi có đơn mới */
  ORDER_NEW: 'order:new',
  /** Gửi cho quán và khách khi đơn đổi trạng thái */
  ORDER_UPDATED: 'order:updated',
} as const;
