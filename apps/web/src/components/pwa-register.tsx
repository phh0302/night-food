'use client';

import { useEffect } from 'react';

/** Đăng ký service worker (cần cho thông báo đẩy và cài app lên màn hình chính) */
export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* trình duyệt chặn (vd chế độ ẩn danh): web vẫn chạy bình thường */
    });
  }, []);
  return null;
}
