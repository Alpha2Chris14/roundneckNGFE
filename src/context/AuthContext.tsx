import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { storage } from '@/lib/storage';
import type { User } from '@/lib/types';

interface AuthCtx {
  user: User | null; loading: boolean; signedIn: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: { name: string; email: string; password: string; password_confirmation: string; phone?: string }) => Promise<void>;
  google: (idToken: string) => Promise<void>;
  setSession: (token: string) => void;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

interface AuthRes { user: User; token: string }

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(storage.token);
  const me = useQuery({
    queryKey: ['me', token], enabled: !!token, retry: false,
    queryFn: async () => (await api<{ user: User }>('auth/me')).user,
  });

  useEffect(() => {
    const expired = () => { setToken(null); qc.removeQueries({ queryKey: ['me'] }); };
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, [qc]);

  const setSession = useCallback((t: string) => {
    storage.token = t; setToken(t);
    qc.invalidateQueries({ queryKey: ['cart'] });   // a guest cart merges into the account cart
    qc.invalidateQueries({ queryKey: ['orders'] });
  }, [qc]);

  const finish = useCallback((r: AuthRes) => { setSession(r.token); qc.setQueryData(['me', r.token], r.user); }, [setSession, qc]);

  const value: AuthCtx = {
    user: token ? me.data ?? null : null, loading: !!token && me.isLoading, signedIn: !!token,
    login: async (email, password) => finish(await api<AuthRes>('auth/login', { method: 'POST', auth: 'none', body: { email, password, device_name: 'web' } })),
    register: async (data) => finish(await api<AuthRes>('auth/register', { method: 'POST', auth: 'none', body: { ...data, device_name: 'web' } })),
    google: async (idToken) => finish(await api<AuthRes>('auth/google', { method: 'POST', auth: 'none', body: { id_token: idToken, device_name: 'web' } })),
    setSession,
    logout: async () => {
      try { await api('auth/logout', { method: 'POST' }); } catch { /* already signed out */ }
      storage.token = null; storage.cartToken = null; setToken(null);
      qc.removeQueries({ queryKey: ['me'] }); qc.invalidateQueries({ queryKey: ['cart'] });
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
