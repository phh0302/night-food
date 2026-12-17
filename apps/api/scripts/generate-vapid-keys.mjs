/* eslint-disable no-console -- script dòng lệnh, in kết quả ra màn hình */
// Tạo cặp khoá cho thông báo đẩy (Web Push). Chạy: pnpm push:keys
// Dán 2 dòng in ra vào file .env ở gốc dự án rồi khởi động lại API.
import { generateVAPIDKeys } from 'web-push';

const { publicKey, privateKey } = generateVAPIDKeys();
console.log('# Dán vào .env (giữ bí mật VAPID_PRIVATE_KEY, không commit lên git)');
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
