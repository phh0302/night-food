'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  postJson,
  refreshSession,
  setAccessToken,
  type AuthResponse,
  type SessionUser,
} from './api';

type Status = 'loading' | 'authenticated' | 'guest';

export interface RegisterInput {
  phone: string;
  name: string;
  password: string;
  role: 'customer' | 'merchant';
}

interface AuthContextValue {
  status: Status;
  user: SessionUser | null;
  /** true nếu vừa chủ động đăng xuất (để trang bảo vệ đưa về trang chủ, không phải /login) */
  loggedOut: boolean;
  login: (phone: string, password: string) => Promise<SessionUser>;
  register: (input: RegisterInput) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [loggedOut, setLoggedOut] = useState(false);

  // Khôi phục phiên khi mở trang (dựa vào cookie refresh)
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((data) => {
        if (cancelled) return;
        setUser(data?.user ?? null);
        setStatus(data ? 'authenticated' : 'guest');
      })
      .catch(() => !cancelled && setStatus('guest'));
    return () => {
      cancelled = true;
    };
  }, []);

  const applySession = useCallback((data: AuthResponse) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus('authenticated');
    setLoggedOut(false);
    return data.user;
  }, []);

  const login = useCallback(
    async (phone: string, password: string) =>
      applySession(await postJson<AuthResponse>('/auth/login', { phone, password })),
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) =>
      applySession(await postJson<AuthResponse>('/auth/register', input)),
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      // Import động để không kéo socket.io vào mọi trang ngay từ đầu
      const [{ detachDeviceOnLogout }, { disconnectSocket }] = await Promise.all([
        import('./push'),
        import('./socket'),
      ]);
      await detachDeviceOnLogout();
      disconnectSocket();
      await postJson('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
      setLoggedOut(true);
      setStatus('guest');
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, loggedOut, login, register, logout }),
    [status, user, loggedOut, login, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng bên trong <AuthProvider>');
  return ctx;
}
