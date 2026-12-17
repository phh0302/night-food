'use client';

import { SocketEvents } from '@night-food/shared';
import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, getAccessToken, refreshSession } from './api';
import { useAuth } from './auth';

let socket: Socket | null = null;

function getSocket(): Socket {
  if (socket) return socket;
  socket = io(API_URL, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    // Hàm được gọi lại mỗi lần (kết nối lại) nên luôn dùng token mới nhất
    auth: (cb) => cb({ token: getAccessToken() }),
    reconnectionDelayMax: 10_000,
  });
  // Token hết hạn: server ngắt kết nối → lấy token mới rồi kết nối lại
  socket.on('auth_error', async () => {
    const session = await refreshSession();
    if (session) setTimeout(() => socket?.connect(), 300);
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

type Handlers = {
  /** Mỗi lần kết nối (hoặc kết nối lại) thành công: nên tải lại dữ liệu để không sót gì */
  onReady?: () => void;
  /** Mất kết nối (rớt mạng, máy chủ khởi động lại…); socket.io tự kết nối lại */
  onDisconnect?: () => void;
  onOrderNew?: (order: unknown) => void;
  onOrderUpdated?: (order: unknown) => void;
};

/** Nghe sự kiện realtime khi đã đăng nhập. Tự kết nối, tự huỷ khi rời trang. */
export function useRealtime(handlers: Handlers) {
  const { status } = useAuth();
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (status !== 'authenticated') return;
    const s = getSocket();
    const ready = () => ref.current.onReady?.();
    const lost = () => ref.current.onDisconnect?.();
    const created = (o: unknown) => ref.current.onOrderNew?.(o);
    const updated = (o: unknown) => ref.current.onOrderUpdated?.(o);
    s.on('ready', ready);
    s.on('disconnect', lost);
    s.on(SocketEvents.ORDER_NEW, created);
    s.on(SocketEvents.ORDER_UPDATED, updated);
    if (!s.connected) s.connect();
    return () => {
      s.off('ready', ready);
      s.off('disconnect', lost);
      s.off(SocketEvents.ORDER_NEW, created);
      s.off(SocketEvents.ORDER_UPDATED, updated);
    };
  }, [status]);
}
