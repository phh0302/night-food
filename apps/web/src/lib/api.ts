import type { UserRole } from '@night-food/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface SessionUser {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  user: SessionUser;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Access token chỉ nằm trong bộ nhớ (không lưu localStorage) để giảm rủi ro bị XSS đọc trộm.
// Refresh token nằm trong cookie httpOnly do API đặt.
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const getAccessToken = () => accessToken;

async function parseError(res: Response): Promise<ApiError> {
  let message = 'Có lỗi xảy ra, vui lòng thử lại';
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) message = body.message[0];
    else if (body.message) message = body.message;
  } catch {
    /* body không phải JSON */
  }
  if (res.status === 429) message = 'Bạn thao tác quá nhanh, vui lòng đợi một chút';
  return new ApiError(res.status, message);
}

async function rawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  // FormData (upload ảnh) để trình duyệt tự đặt Content-Type kèm boundary
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ');
  }
}

// Gộp các lần refresh chạy song song thành một (React StrictMode, nhiều request cùng hết hạn).
let refreshing: Promise<AuthResponse | null> | null = null;

async function doRefresh(): Promise<AuthResponse | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await rawFetch('/auth/refresh', { method: 'POST' });
    if (res.status === 204) break; // chưa có phiên đăng nhập
    if (res.ok) {
      const data = (await res.json()) as AuthResponse;
      setAccessToken(data.accessToken);
      return data;
    }
    // Tab khác vừa xoay vòng token: đợi chút rồi thử lại với cookie mới
    if (res.status === 401 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 400));
      continue;
    }
    break;
  }
  setAccessToken(null);
  return null;
}

export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= doRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Gọi API kèm access token; gặp 401 sẽ tự refresh một lần rồi gọi lại. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await rawFetch(path, init);
  if (res.status === 401 && accessToken && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await rawFetch(path, init);
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const send =
  (method: string) =>
  <T>(path: string, body?: unknown) =>
    api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const postJson = send('POST');
export const patchJson = send('PATCH');
export const putJson = send('PUT');
export const del = send('DELETE');

/** Tải ảnh lên, trả về đường dẫn dạng /uploads/xxx.jpg */
export async function uploadImage(file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) throw new ApiError(400, 'Ảnh tối đa 2MB');
  const form = new FormData();
  form.append('file', file);
  const { url } = await api<{ url: string }>('/merchant/uploads', { method: 'POST', body: form });
  return url;
}

/** Đường dẫn ảnh đầy đủ để hiển thị */
export const imageSrc = (path: string | null | undefined) => (path ? `${API_URL}${path}` : null);
