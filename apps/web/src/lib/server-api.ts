import 'server-only';
import { API_URL } from './api';

/**
 * Địa chỉ API dùng khi trang được dựng trên máy chủ (server component).
 * Trên production web và API chạy cùng mạng Docker, gọi thẳng http://api:4000
 * cho nhanh và không phải vòng ra Internet rồi quay lại.
 * Ở máy dev không đặt API_INTERNAL_URL thì dùng chung địa chỉ công khai.
 */
export const SERVER_API_URL = process.env.API_INTERNAL_URL ?? API_URL;
