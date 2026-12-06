import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api, errorMessage, requestFull } from '@/lib/api';
import { toMajor } from '@/lib/money';
import { storage } from '@/lib/storage';
import { countryName } from '@/lib/countries';
import type { Order } from '@/lib/types';
import { IconCopy } from './icons';
import { Field, StatusBadge } from './ui';

function Copy({ value, label }: { value: string; label: string }) {
  const { toast } = useToast();
  return <button type="button" aria-label={`Copy ${label}`} className="ml-2 inline-grid h-7 w-7 place-items-center rounded-full text-ink/50 hover:bg-mist hover:text-ink" onClick={() => navigator.clipboard?.writeText(value).then(() => toast(`${label} copied`))}><IconCopy width={15} height={15} /></button>;
}

function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState(() => new Date(until).getTime() - Date.now());
  useEffect(() => { const t = setInterval(() => setLeft(new Date(until).getTime() - Date.now()), 1000); return () => clearInterval(t); }, [until]);
  if (left <= 0) return <span className="text-red-700">expired</span>;
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000), s = Math.floor((left % 60_000) / 1000);
  return <span className="font-mono">{h > 0 ? `${h}h ` : ''}{String(m).padStart(2, '0')}m {String(s).padStart(2, '0')}s</span>;
}

export default function OrderView({ order, token, onChange }: { order: Order; token?: string | null; onChange?: () => void }) {
  const { format, store } = useStore();
  const { signedIn, setSession } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const money = (v: number) => format(v, order.currency);
  const dec = store?.currencies.find((c) => c.code === order.currency)?.decimals ?? 2;
  const canAct = !!token || signedIn;
  const inst = order.payment_instructions;
  const cancellable = canAct && (order.status === 'pending' || (order.status === 'confirmed' && order.fulfillment_status === 'unfulfilled'));
  const [busy, setBusy] = useState(false);

  // --- proof of payment
  const [file, setFile] = useState<File | null>(null);
  const [sender, setSender] = useState(''); const [amount, setAmount] = useState(toMajor(order.balance_due, dec)); const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10)); const [note, setNote] = useState('');
  const [perr, setPerr] = useState<ApiError | null>(null);
  const uploadProof = async (e: FormEvent) => {
    e.preventDefault(); if (!file) return; setBusy(true); setPerr(null);
    const form = new FormData();
    if (token) form.append('token', token);
    form.append('proof', file); form.append('sender_name', sender); form.append('amount', amount); form.append('paid_on', paidOn); if (note) form.append('note', note);
    try { const r = await api<{ message: string }>(`orders/${order.number}/payment-proof`, { method: 'POST', form }); toast(r.message); setFile(null); onChange?.(); } catch (x) { if (x instanceof ApiError) setPerr(x); toast(errorMessage(x), 'error'); } finally { setBusy(false); }
  };

  const payNow = async (method: string) => {
    setBusy(true);
    try {
      const r = await api<{ data: { type: string; authorization_url?: string } }>(`orders/${order.number}/pay`, { method: 'POST', body: { token, payment_method: method } });
      if (r.data.type === 'redirect' && r.data.authorization_url) window.location.href = r.data.authorization_url; else onChange?.();
    } catch (x) { toast(errorMessage(x), 'error'); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!window.confirm('Cancel this order?')) return;
    setBusy(true);
    try { await api(`orders/${order.number}/cancel`, { method: 'POST', body: { token, reason: 'Cancelled by customer' } }); toast('Order cancelled'); onChange?.(); } catch (x) { toast(errorMessage(x), 'error'); } finally { setBusy(false); }
  };
  const invoice = async () => {
    try { const r = await requestFull<string>(`orders/${order.number}/invoice`, { query: { token } }); window.open(URL.createObjectURL(new Blob([String(r.body)], { type: 'text/html' })), '_blank'); } catch (x) { toast(errorMessage(x), 'error'); }
  };

  // --- create account after guest checkout
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [aerr, setAerr] = useState<ApiError | null>(null);
  const createAccount = async (e: FormEvent) => {
    e.preventDefault(); setAerr(null); setBusy(true);
    try { const r = await api<{ message: string; token: string }>(`orders/${order.number}/create-account`, { method: 'POST', auth: 'none', body: { token, password: pw, password_confirmation: pw2, name: `${order.shipping_address.first_name} ${order.shipping_address.last_name}` } }); setSession(r.token); toast(r.message); navigate('/account'); } catch (x) { if (x instanceof ApiError) setAerr(x); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {order.payment_status === 'paid' && order.status !== 'cancelled' && <div className="rounded-2xl bg-green-50 p-4 text-sm text-green-900"><b>Payment received.</b> Thank you! We’ll email you when it ships.</div>}
        {order.status === 'cancelled' && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">This order was cancelled.</div>}

        {order.payment_status === 'unpaid' && order.status === 'pending' && !inst && canAct && (
          <div className="card p-5"><p className="font-medium">Complete your payment</p><p className="mt-1 text-sm text-ink/60">{order.reserved_until && <>Your items are reserved for <Countdown until={order.reserved_until} />.</>}</p>
            <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} onClick={() => payNow('paystack')} className="btn btn-primary">Pay now</button><button disabled={busy} onClick={() => payNow('bank_transfer')} className="btn btn-outline">Pay by bank transfer</button></div></div>
        )}

        {inst && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
          <div className="card p-5">
            <div className="flex items-center justify-between"><p className="font-semibold">Pay by bank transfer</p><StatusBadge value={inst.status} /></div>
            {inst.status === 'rejected' && <p className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">We could not confirm your transfer: {inst.rejected_reason}. Please upload a new proof.</p>}
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-ink/60">Bank</dt><dd className="font-medium">{inst.bank_name}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/60">Account name</dt><dd className="font-medium">{inst.account_name}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/60">Account number</dt><dd className="font-mono text-base font-semibold">{inst.account_number}<Copy value={inst.account_number} label="Account number" /></dd></div>
              <div className="flex justify-between"><dt className="text-ink/60">Amount</dt><dd className="font-semibold">{money(order.balance_due || inst.amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/60">Reference (narration)</dt><dd className="font-mono">{inst.reference}<Copy value={inst.reference} label="Reference" /></dd></div>
            </dl>
            {order.reserved_until && <p className="mt-3 text-xs text-ink/55">We hold your items for <Countdown until={order.reserved_until} />. After you send the money, upload your receipt below.</p>}
            {canAct && (
              <form onSubmit={uploadProof} className="mt-5 space-y-3 border-t border-line pt-5">
                <p className="text-sm font-medium">Upload proof of payment</p>
                <Field label="Receipt (JPG, PNG or PDF, max 5 MB)" error={perr?.field('proof')}><input type="file" accept="image/jpeg,image/png,application/pdf" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="input" /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Sender name" error={perr?.field('sender_name')}><input className="input" value={sender} onChange={(e) => setSender(e.target.value)} /></Field>
                  <Field label={`Amount sent (${order.currency})`} error={perr?.field('amount')}><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
                  <Field label="Date paid" error={perr?.field('paid_on')}><input type="date" className="input" value={paidOn} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setPaidOn(e.target.value)} /></Field>
                  <Field label="Note (optional)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
                </div>
                <button className="btn btn-primary w-full" disabled={busy || !file}>{busy ? 'Uploading…' : 'Send proof'}</button>
                {inst.status === 'pending_verification' && <p className="text-xs text-ink/55">Status: awaiting confirmation. We’ll email you as soon as it’s verified.</p>}
              </form>
            )}
          </div>
        )}

        {order.shipments.length > 0 && (
          <div className="card p-5"><p className="mb-3 font-semibold">Shipments</p>
            {order.shipments.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 first:border-0 first:pt-0 text-sm">
                <div><p className="font-medium">{s.carrier ?? 'Carrier'} {s.service}</p>{s.tracking_number && <p className="text-ink/60">Tracking: {s.tracking_number}</p>}{s.estimated_delivery && <p className="text-xs text-ink/50">Estimated delivery {new Date(s.estimated_delivery).toLocaleDateString()}</p>}</div>
                <div className="flex items-center gap-3"><StatusBadge value={s.status} />{s.tracking_url && <a href={s.tracking_url} target="_blank" rel="noreferrer" className="btn btn-outline">Track</a>}</div>
              </div>
            ))}
          </div>
        )}

        <div className="card p-5"><p className="mb-4 font-semibold">Order timeline</p>
          <ol className="relative space-y-5 border-l border-line pl-5">
            {[...order.timeline].reverse().map((t, i) => (
              <li key={i}><span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${i === 0 ? 'bg-ink' : 'bg-ink/25'}`} /><p className="text-sm font-medium capitalize">{(t.to ?? t.type).replace(/_/g, ' ')}</p>{t.note && <p className="text-sm text-ink/60">{t.note}</p>}<p className="text-xs text-ink/40">{new Date(t.at).toLocaleString()}</p></li>
            ))}
          </ol>
        </div>

        {!signedIn && token && (
          <details className="card p-5"><summary className="cursor-pointer font-medium">Create an account to track your orders</summary>
            <form onSubmit={createAccount} className="mt-4 space-y-3">
              <p className="text-sm text-ink/60">We’ll use {order.shipping_address.first_name}’s details from this order. Your past orders join your account once you verify your email.</p>
              <Field label="Password" error={aerr?.field('password')}><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} minLength={10} required autoComplete="new-password" /></Field>
              <Field label="Confirm password"><input type="password" className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" /></Field>
              {aerr && !aerr.field('password') && <p className="text-sm text-red-600">{aerr.message}</p>}
              <button className="btn btn-primary" disabled={busy}>Create account</button>
            </form>
          </details>
        )}
      </div>

      <aside className="space-y-4">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between"><p className="font-semibold">Summary</p><span className="flex gap-1"><StatusBadge value={order.status} /></span></div>
          <ul className="divide-y divide-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex gap-3 py-3"><div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-mist">{i.image_url && <img src={i.image_url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}</div>
                <div className="min-w-0 flex-1 text-sm"><p className="truncate font-medium">{i.name}</p>{i.variant_title && i.variant_title !== 'Default' && <p className="text-xs text-ink/55">{i.variant_title}</p>}<p className="text-xs text-ink/55">Qty {i.quantity}</p></div><p className="text-sm font-medium">{money(i.total)}</p></li>
            ))}
          </ul>
          <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-ink/70"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
            {order.discount_total > 0 && <div className="flex justify-between text-ink/70"><span>Discount</span><span>−{money(order.discount_total)}</span></div>}
            <div className="flex justify-between text-ink/70"><span>Shipping{order.shipping_method?.label ? ` (${order.shipping_method.label})` : ''}</span><span>{order.shipping_total ? money(order.shipping_total) : 'Free'}</span></div>
            {order.tax_total > 0 && <div className="flex justify-between text-ink/70"><span>Tax</span><span>{money(order.tax_total)}</span></div>}
            <div className="flex justify-between pt-1 text-base font-semibold"><span>Total</span><span>{money(order.total)}</span></div>
            <div className="flex justify-between text-xs text-ink/50"><span>Payment</span><StatusBadge value={order.payment_status} /></div>
          </div>
        </div>
        <div className="card p-5 text-sm"><p className="mb-1 font-semibold">Shipping to</p><p className="text-ink/70">{order.shipping_address.first_name} {order.shipping_address.last_name}<br />{order.shipping_address.line1}{order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ''}<br />{order.shipping_address.city}{order.shipping_address.region ? `, ${order.shipping_address.region}` : ''} {order.shipping_address.postal_code}<br />{countryName(order.shipping_address.country)}</p></div>
        <div className="flex flex-wrap gap-2">
          {canAct && <button onClick={invoice} className="btn btn-outline">Invoice</button>}
          {cancellable && <button onClick={cancel} disabled={busy} className="btn btn-outline text-red-700">Cancel order</button>}
          <Link to="/shop" className="btn btn-ghost">Continue shopping</Link>
        </div>
      </aside>
    </div>
  );
}

export { storage };
