import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { storage } from '@/lib/storage';
import type { Cart } from '@/lib/types';

interface CartCtx {
  cart?: Cart; loading: boolean; count: number; open: boolean; setOpen: (o: boolean) => void;
  flight: CartFlight | null;
  add: (variantId: number, quantity?: number, productId?: number, imageUrl?: string | null, sourceElement?: HTMLElement) => Promise<void>;
  addMany: (items: { variantId: number; productId: number; imageUrl?: string | null }[], sourceElement?: HTMLElement) => Promise<void>;
  setQty: (variantId: number, quantity: number) => Promise<void>;
  remove: (variantId: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
  /** call after a successful checkout: the server converted the cart, so start fresh */
  reset: () => void;
}
export interface CartFlight { id: number; x: number; y: number; dx: number; dy: number; image: string | null }
const Ctx = createContext<CartCtx>(null as unknown as CartCtx);
export const useCart = () => useContext(Ctx);

export function CartProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [flight, setFlight] = useState<CartFlight | null>(null);
  const q = useQuery({ queryKey: ['cart'], queryFn: async () => (await api<{ data: Cart }>('cart')).data });
  const put = (c: Cart) => qc.setQueryData(['cart'], c);

  const addM = useMutation({ mutationFn: (v: { variantId: number; quantity: number }) => api<{ data: Cart }>('cart/items', { method: 'POST', body: { variant_id: v.variantId, quantity: v.quantity } }), onSuccess: (r) => put(r.data) });
  const addManyM = useMutation({ mutationFn: (items: { variantId: number; productId: number; imageUrl?: string | null }[]) => api<{ data: Cart }>('cart/items/bulk', { method: 'POST', body: { items: items.map((item) => ({ variant_id: item.variantId, quantity: 1 })) } }), onSuccess: (r) => put(r.data) });
  const qtyM = useMutation({ mutationFn: (v: { variantId: number; quantity: number }) => api<{ data: Cart }>(`cart/items/${v.variantId}`, { method: 'PATCH', body: { quantity: v.quantity } }), onSuccess: (r) => put(r.data) });
  const rmM = useMutation({ mutationFn: (variantId: number) => api<{ data: Cart }>(`cart/items/${variantId}`, { method: 'DELETE' }), onSuccess: (r) => put(r.data) });
  const couponM = useMutation({ mutationFn: (code: string) => api<{ data: Cart }>('cart/coupon', { method: 'POST', body: { code } }), onSuccess: (r) => put(r.data) });
  const rmCouponM = useMutation({ mutationFn: () => api<{ data: Cart }>('cart/coupon', { method: 'DELETE' }), onSuccess: (r) => put(r.data) });

  const reset = useCallback(() => { storage.cartToken = null; qc.removeQueries({ queryKey: ['cart'] }); qc.invalidateQueries({ queryKey: ['cart'] }); }, [qc]);

  const value: CartCtx = {
    cart: q.data, loading: q.isLoading, count: q.data?.items.reduce((n, i) => n + i.quantity, 0) ?? 0, open, setOpen, flight,
    add: async (variantId, quantity = 1, productId, imageUrl, sourceElement) => {
      const sourceTarget = sourceElement ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      const source = sourceTarget?.closest<HTMLElement>('[data-cart-source]') ?? null;
      const sourceRect = source?.getBoundingClientRect();
      const targetRect = document.querySelector<HTMLElement>('[data-cart-target]')?.getBoundingClientRect();
      await addM.mutateAsync({ variantId, quantity });
      track('add_to_cart', { product_id: productId });
      if (sourceRect && targetRect) {
        const width = 52;
        const height = 68;
        const x = sourceRect.left + sourceRect.width / 2 - width / 2;
        const y = sourceRect.top + sourceRect.height / 2 - height / 2;
        setFlight({
          id: Date.now(),
          x,
          y,
          dx: targetRect.left + targetRect.width / 2 - x - width / 2,
          dy: targetRect.top + targetRect.height / 2 - y - height / 2,
          image: imageUrl ?? source?.querySelector('img')?.src ?? null,
        });
      }
      setOpen(true);
    },
    addMany: async (items, sourceElement) => {
      if (items.length === 0) return;
      const sourceTarget = sourceElement ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      const source = sourceTarget?.closest<HTMLElement>('[data-cart-source]') ?? null;
      const sourceRect = source?.getBoundingClientRect();
      const targetRect = document.querySelector<HTMLElement>('[data-cart-target]')?.getBoundingClientRect();
      await addManyM.mutateAsync(items);
      items.forEach((item) => track('add_to_cart', { product_id: item.productId }));
      if (sourceRect && targetRect) {
        const width = 52;
        const height = 68;
        const x = sourceRect.left + sourceRect.width / 2 - width / 2;
        const y = sourceRect.top + sourceRect.height / 2 - height / 2;
        setFlight({
          id: Date.now(),
          x,
          y,
          dx: targetRect.left + targetRect.width / 2 - x - width / 2,
          dy: targetRect.top + targetRect.height / 2 - y - height / 2,
          image: items[0].imageUrl ?? source?.querySelector('img')?.src ?? null,
        });
      }
      setOpen(true);
    },
    setQty: async (variantId, quantity) => { await qtyM.mutateAsync({ variantId, quantity }); },
    remove: async (variantId) => { await rmM.mutateAsync(variantId); },
    applyCoupon: async (code) => { await couponM.mutateAsync(code); },
    removeCoupon: async () => { await rmCouponM.mutateAsync(); },
    reset,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
