import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CouponBox } from '@/components/CartDrawer';
import { Empty, Field, PageLoader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { ApiError, api, errorMessage } from '@/lib/api';
import { track } from '@/lib/analytics';
import { COUNTRIES } from '@/lib/countries';
import { useDebounced } from '@/lib/hooks';
import { storage } from '@/lib/storage';
import type { Address, Order, PaymentMethod, PaymentStart, ShippingRate } from '@/lib/types';
import { MapAddressSelector } from '@/components/MapAddressSelector';

const blank = (country: string): Address => ({ first_name: '', last_name: '', phone: '', line1: '', line2: '', city: '', region: '', postal_code: '', country });

export default function Checkout() {
  const navigate = useNavigate();
  const { cart, loading, reset } = useCart();
  const { store, format } = useStore();
  const { user, signedIn } = useAuth();

  const [email, setEmail] = useState('');
  const [addr, setAddr] = useState<Address>(blank(store?.settings.default_country || 'NG'));
  const [note, setNote] = useState('');
  const [rateId, setRateId] = useState('');
  const [method, setMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const fe = (k: string) => err?.field(k);
  const set = (k: keyof Address, v: string) => setAddr((a) => ({ ...a, [k]: v }));

  useEffect(() => { track('checkout_start'); }, []);
  useEffect(() => { if (user && !email) setEmail(user.email); }, [user, email]);
  useEffect(() => { if (store?.settings.default_country && !addr.line1) setAddr((a) => ({ ...a, country: store.settings.default_country as string })); /* eslint-disable-next-line */ }, [store?.settings.default_country]);

  // saved addresses for signed-in customers
  const saved = useQuery({ queryKey: ['addresses'], enabled: signedIn, queryFn: async () => (await api<{ data: Address[] }>('addresses')).data });
  useEffect(() => {
    const d = saved.data?.find((a) => a.is_default_shipping) ?? saved.data?.[0];
    if (d && !addr.line1) setAddr({ ...blank(d.country), ...d });
    /* eslint-disable-next-line */
  }, [saved.data]);

  const complete = !!(addr.first_name && addr.last_name && addr.line1 && addr.city && addr.country);
  const dAddr = useDebounced(addr, 500);
  const addrKey = JSON.stringify([dAddr.line1, dAddr.city, dAddr.region, dAddr.postal_code, dAddr.country]);
  const needsShipping = cart?.needs_shipping ?? true;

  const rates = useQuery({
    queryKey: ['rates', addrKey, cart?.totals.subtotal, cart?.items.length], enabled: !!cart?.items.length && needsShipping && complete,
    queryFn: async () => (await api<{ data: ShippingRate[] }>('checkout/shipping-rates', { method: 'POST', body: { shipping_address: dAddr } })).data,
  });
  useEffect(() => { if (rates.data) setRateId((cur) => (rates.data.some((r) => r.id === cur) ? cur : rates.data[0]?.id ?? '')); }, [rates.data]);

  const methods = useQuery({
    queryKey: ['pay-methods', addr.country, cart?.totals.total], enabled: !!cart?.items.length,
    queryFn: async () => (await api<{ data: PaymentMethod[] }>('checkout/payment-methods', { query: { country: addr.country } })).data,
  });
  useEffect(() => { if (methods.data) setMethod((cur) => (methods.data.some((m) => m.code === cur) ? cur : methods.data[0]?.code ?? '')); }, [methods.data]);

  const rate = rates.data?.find((r) => r.id === rateId);
  const shipping = !needsShipping || cart?.free_shipping ? 0 : rate?.price ?? 0;
  const total = (cart?.totals.total ?? 0) + shipping;

  const place = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      const r = await api<{ data: { order: Order; payment: PaymentStart; order_token: string | null } }>('checkout', {
        method: 'POST',
        body: { email: signedIn ? undefined : email, phone: addr.phone || undefined, shipping_address: { ...addr, line2: addr.line2 || undefined, region: addr.region || undefined, postal_code: addr.postal_code || undefined, phone: addr.phone || undefined }, shipping_rate_id: needsShipping ? rateId : undefined, payment_method: method, note: note || undefined },
      });
      const { order, payment, order_token } = r.data;
      if (order_token) storage.saveOrderToken(order.number, order_token);
      reset();
      if (payment.type === 'redirect') { track('payment_submitted'); window.location.href = payment.authorization_url; return; }
      navigate(`/orders/${order.number}`, { replace: true });
    } catch (x) {
      if (x instanceof ApiError) { setErr(x); if (x.code === 'insufficient_stock' || x.code === 'unavailable') window.scrollTo({ top: 0, behavior: 'smooth' }); } else setErr(new ApiError(0, errorMessage(x)));
    } finally { setBusy(false); }
  };

  if (loading) return <PageLoader />;
  if (!cart || !cart.items.length) return <div className="container-x"><Empty title="Your cart is empty"><Link to="/shop" className="btn btn-primary mt-2">Start shopping</Link></Empty></div>;
  const cur = cart.currency;
  const bizError = err && !err.errors ? err.message : null;
  const canPlace = complete && !!method && (!needsShipping || !!rateId) && (signedIn || !!email) && !busy;

  return (
    <form onSubmit={place} className="container-x py-8 md:py-12">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Checkout</h1>
      {bizError && <div role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{bizError}</div>}
      {cart.warnings.map((w, i) => <p key={i} className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{w.message}</p>)}

      <div className="grid gap-10 lg:grid-cols-[1fr_400px]">
        <div className="space-y-10">
          <section aria-labelledby="c1"><h2 id="c1" className="mb-4 text-lg font-semibold">1. Contact</h2>
            {signedIn ? <p className="text-sm text-ink/70">Signed in as <b>{user?.email}</b></p> : (
              <div className="space-y-3"><Field label="Email" error={fe('email')}><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
                <p className="text-xs text-ink/50">No account needed. <Link to="/login" className="underline">Have an account? Sign in</Link></p></div>
            )}
          </section>

          <section aria-labelledby="c2"><h2 id="c2" className="mb-4 text-lg font-semibold">2. Delivery address</h2>
            {!!saved.data?.length && (
              <select className="input mb-4" aria-label="Saved addresses" value="" onChange={(e) => { const a = saved.data?.find((x) => String(x.id) === e.target.value); if (a) setAddr({ ...blank(a.country), ...a }); }}>
                <option value="">Use a saved address…</option>{saved.data.map((a) => <option key={a.id} value={a.id}>{a.label ? `${a.label}: ` : ''}{a.line1}, {a.city}</option>)}
              </select>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First name" error={fe('shipping_address.first_name')}><input required className="input" autoComplete="given-name" value={addr.first_name} onChange={(e) => set('first_name', e.target.value)} /></Field>
              <Field label="Last name" error={fe('shipping_address.last_name')}><input required className="input" autoComplete="family-name" value={addr.last_name} onChange={(e) => set('last_name', e.target.value)} /></Field>
              <div className="sm:col-span-2"><MapAddressSelector value={addr} onChange={(location) => setAddr((current) => ({ ...current, ...location }))} /></div>
              <div className="sm:col-span-2"><Field label="Address" error={fe('shipping_address.line1')}><input required className="input" autoComplete="address-line1" value={addr.line1} onChange={(e) => set('line1', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Apartment, suite (optional)"><input className="input" autoComplete="address-line2" value={addr.line2 ?? ''} onChange={(e) => set('line2', e.target.value)} /></Field></div>
              <Field label="City" error={fe('shipping_address.city')}><input required className="input" autoComplete="address-level2" value={addr.city} onChange={(e) => set('city', e.target.value)} /></Field>
              <Field label="State / region"><input className="input" autoComplete="address-level1" value={addr.region ?? ''} onChange={(e) => set('region', e.target.value)} /></Field>
              <Field label="Postal code"><input className="input" autoComplete="postal-code" value={addr.postal_code ?? ''} onChange={(e) => set('postal_code', e.target.value)} /></Field>
              <Field label="Country" error={fe('shipping_address.country')}><select className="input" autoComplete="country" value={addr.country} onChange={(e) => set('country', e.target.value)}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
              <div className="sm:col-span-2"><Field label="Phone" error={fe('phone')}><input type="tel" className="input" autoComplete="tel" value={addr.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field></div>
            </div>
          </section>

          {needsShipping && (
            <section aria-labelledby="c3"><h2 id="c3" className="mb-4 text-lg font-semibold">3. Shipping method</h2>
              {!complete && <p className="text-sm text-ink/55">Enter your address to see delivery options.</p>}
              {complete && rates.isFetching && <p className="text-sm text-ink/55">Finding delivery options…</p>}
              {complete && rates.data?.length === 0 && !rates.isFetching && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Sorry, we can’t ship to this address yet. Try another country, or contact us via chat.</p>}
              <div className="space-y-2">{rates.data?.map((r) => (
                <label key={r.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${rateId === r.id ? 'border-ink bg-mist' : 'border-line'}`}>
                  <input type="radio" name="rate" checked={rateId === r.id} onChange={() => setRateId(r.id)} />
                  <div className="flex-1"><p className="text-sm font-medium">{r.label}</p>{r.eta_min_days != null && <p className="text-xs text-ink/55">{r.eta_min_days === r.eta_max_days ? `${r.eta_min_days} day${r.eta_min_days === 1 ? '' : 's'}` : `${r.eta_min_days}–${r.eta_max_days} days`}</p>}</div>
                  <p className="text-sm font-semibold">{cart.free_shipping || r.price === 0 ? 'Free' : format(r.price, r.currency)}</p>
                </label>))}</div>
              {fe('shipping_rate_id') && <p className="mt-1 text-xs text-red-600">{fe('shipping_rate_id')}</p>}
            </section>
          )}

          <section aria-labelledby="c4"><h2 id="c4" className="mb-4 text-lg font-semibold">{needsShipping ? '4' : '3'}. Payment</h2>
            <div className="space-y-2">{methods.data?.map((m) => (
              <label key={m.code} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${method === m.code ? 'border-ink bg-mist' : 'border-line'}`}>
                <input type="radio" name="method" className="mt-1" checked={method === m.code} onChange={() => setMethod(m.code)} />
                <div><p className="text-sm font-medium">{m.name}</p>{m.instructions && <p className="text-xs text-ink/55">{m.instructions}</p>}{m.code === 'bank_transfer' && <p className="text-xs text-ink/55">You’ll get our account details next. Your order is held while we wait for your transfer.</p>}</div>
              </label>))}</div>
            {methods.data?.length === 0 && <p className="text-sm text-red-700">No payment methods are available for your order right now.</p>}
          </section>

          <Field label="Order note (optional)"><textarea className="input min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></Field>
        </div>

        {/* summary */}
        <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-24">
          <p className="font-semibold">Order summary</p>
          <ul className="divide-y divide-line">{cart.items.map((i) => (
            <li key={i.variant_id} className="flex gap-3 py-3"><div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-mist">{i.image_url && <img src={i.image_url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}<span className="absolute right-0 top-0 grid h-5 min-w-[20px] place-items-center rounded-bl-lg bg-ink px-1 text-[10px] font-bold text-white">{i.quantity}</span></div>
              <div className="min-w-0 flex-1 text-sm"><p className="truncate font-medium">{i.name}</p>{i.variant_title !== 'Default' && <p className="text-xs text-ink/55">{i.variant_title}</p>}</div><p className="text-sm">{format(i.line_total, cur)}</p></li>))}</ul>
          <CouponBox />
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-ink/70"><span>Subtotal</span><span>{format(cart.totals.subtotal, cur)}</span></div>
            {cart.totals.discount_total > 0 && <div className="flex justify-between text-ink/70"><span>Discount</span><span>−{format(cart.totals.discount_total, cur)}</span></div>}
            {needsShipping && <div className="flex justify-between text-ink/70"><span>Shipping</span><span>{rate || cart.free_shipping ? (shipping ? format(shipping, cur) : 'Free') : '—'}</span></div>}
            {cart.totals.tax_total > 0 && <div className="flex justify-between text-ink/70"><span>Tax</span><span>{format(cart.totals.tax_total, cur)}</span></div>}
            <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold"><span>Total</span><span>{format(total, cur)}</span></div>
          </div>
          <button className="btn btn-primary w-full py-3 text-base" disabled={!canPlace}>{busy ? 'Placing order…' : method === 'bank_transfer' ? 'Place order & get bank details' : 'Place order & pay'}</button>
          <p className="text-center text-xs text-ink/45">The final total is confirmed by our server when you place the order.</p>
        </aside>
      </div>
    </form>
  );
}
