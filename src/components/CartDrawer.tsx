import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { errorMessage } from '@/lib/api';
import { IconMinus, IconPlus, IconTrash, IconX } from './icons';

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { cart, setQty, remove } = useCart();
  const { format } = useStore();
  const { toast } = useToast();
  if (!cart) return null;
  const run = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast(errorMessage(e), 'error'); } };
  return (
    <ul className="divide-y divide-line">
      {cart.items.map((i) => (
        <li key={i.variant_id} className="flex gap-3 py-4">
          <Link to={`/p/${i.slug}`} className={`${compact ? 'h-20 w-16' : 'h-28 w-24'} shrink-0 overflow-hidden rounded-xl bg-mist`}>{i.image_url && <img src={i.image_url} alt={i.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />}</Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex justify-between gap-2">
              <div className="min-w-0"><Link to={`/p/${i.slug}`} className="block truncate text-sm font-medium">{i.name}</Link>{i.variant_title !== 'Default' && <p className="text-xs text-ink/55">{i.variant_title}</p>}</div>
              <div className="text-right text-sm font-semibold">{format(i.line_total, cart.currency)}{i.line_discount > 0 && <p className="text-xs font-normal text-green-700">−{format(i.line_discount, cart.currency)}</p>}</div>
            </div>
            <div className="mt-auto flex items-center justify-between pt-2">
              <div className="flex items-center rounded-full border border-line">
                <button className="grid h-8 w-8 place-items-center" aria-label="Decrease" onClick={() => run(() => setQty(i.variant_id, i.quantity - 1))}><IconMinus width={16} height={16} /></button>
                <span className="w-6 text-center text-sm" aria-live="polite">{i.quantity}</span>
                <button className="grid h-8 w-8 place-items-center" aria-label="Increase" onClick={() => run(() => setQty(i.variant_id, i.quantity + 1))}><IconPlus width={16} height={16} /></button>
              </div>
              <button className="text-ink/50 hover:text-red-600" aria-label={`Remove ${i.name}`} onClick={() => run(() => remove(i.variant_id))}><IconTrash width={18} height={18} /></button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CouponBox() {
  const { cart, applyCoupon, removeCoupon } = useCart();
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  if (!cart) return null;
  if (cart.discount_code) return (
    <div className="flex items-center justify-between rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
      <span>Code <b>{cart.discount_code}</b> applied</span>
      <button className="text-xs underline" onClick={() => removeCoupon().catch((e) => toast(errorMessage(e), 'error'))}>Remove</button>
    </div>
  );
  // NOT a <form>: this box is also rendered inside the checkout <form>, and nested forms are invalid HTML
  // (pressing Enter would submit the whole checkout).
  const apply = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    try { await applyCoupon(code.trim()); setCode(''); } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="flex gap-2">
      <input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} className="input" placeholder="Discount code" aria-label="Discount code" />
      <button type="button" className="btn btn-outline" disabled={busy} onClick={apply}>Apply</button>
    </div>
  );
}

export function TotalsBox({ showShipping = false }: { showShipping?: boolean }) {
  const { cart } = useCart();
  const { format } = useStore();
  if (!cart) return null;
  const t = cart.totals;
  const row = (l: string, v: string, strong = false) => <div className={`flex justify-between ${strong ? 'text-base font-semibold' : 'text-sm text-ink/70'}`}><span>{l}</span><span>{v}</span></div>;
  return (
    <div className="space-y-2">
      {row('Subtotal', format(t.subtotal, cart.currency))}
      {t.discount_total > 0 && row('Discount', `−${format(t.discount_total, cart.currency)}`)}
      {showShipping && row('Shipping', cart.free_shipping ? 'Free' : t.shipping_total ? format(t.shipping_total, cart.currency) : '—')}
      {t.tax_total > 0 && row(t.tax_inclusive ? 'Includes tax' : 'Tax', format(t.tax_total, cart.currency))}
      {row('Total', format(t.total, cart.currency), true)}
    </div>
  );
}

export default function CartDrawer() {
  const { cart, open, setOpen } = useCart();
  if (!open) return null;
  const empty = !cart || cart.items.length === 0;
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
      <div className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex h-16 items-center justify-between border-b border-line px-5"><h2 className="font-semibold">Your cart</h2><button onClick={() => setOpen(false)} aria-label="Close cart"><IconX /></button></div>
        {empty ? (
          <div className="grid flex-1 place-items-center p-8 text-center"><div><p className="font-medium">Your cart is empty</p><button onClick={() => setOpen(false)} className="btn btn-primary mt-4">Keep shopping</button></div></div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5">
              {cart.warnings.map((w, i) => <p key={i} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{w.message}</p>)}
              <CartLines compact />
            </div>
            <div className="space-y-4 border-t border-line p-5">
              <CouponBox />
              <TotalsBox />
              <p className="text-xs text-ink/50">Shipping and taxes are calculated at checkout.</p>
              <Link to="/checkout" onClick={() => setOpen(false)} className="btn btn-primary w-full">Checkout</Link>
              <Link to="/cart" onClick={() => setOpen(false)} className="block text-center text-sm underline">View full cart</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
