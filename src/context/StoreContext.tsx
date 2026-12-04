import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import { storage } from '@/lib/storage';
import type { StoreInfo } from '@/lib/types';

interface StoreCtx {
  store?: StoreInfo; loading: boolean; error: Error | null;
  currency: string; setCurrency: (c: string) => void;
  format: (minor: number | null | undefined, currency?: string) => string;
}
const Ctx = createContext<StoreCtx>({ loading: true, error: null, currency: 'NGN', setCurrency: () => undefined, format: () => '' });
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['store'], queryFn: async () => (await api<{ data: StoreInfo }>('store', { auth: 'none' })).data, staleTime: 5 * 60_000 });
  const [currency, setCur] = useState<string>(storage.currency || '');
  const store = q.data;

  useEffect(() => {
    if (store && !currency) setCur(store.base_currency);
    if (store && currency && !store.currencies.some((c) => c.code === currency) && currency !== store.base_currency) { storage.currency = null; setCur(store.base_currency); }
  }, [store, currency]);
  useEffect(() => {
    if (store?.name) document.title = store.name === 'My Store' ? 'Roundneckng — Everyday, for everybody' : store.name;
  }, [store?.name]);

  const setCurrency = useCallback((c: string) => {
    storage.currency = c; setCur(c);
    qc.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'store' });   // refetch prices in the new currency
  }, [qc]);

  const effective = currency || store?.base_currency || 'NGN';
  const format = useCallback((minor: number | null | undefined, cur?: string) => formatMoney(minor, cur || effective, store?.currencies), [effective, store?.currencies]);
  const value = useMemo(() => ({ store, loading: q.isLoading, error: q.error as Error | null, currency: effective, setCurrency, format }), [store, q.isLoading, q.error, effective, setCurrency, format]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
