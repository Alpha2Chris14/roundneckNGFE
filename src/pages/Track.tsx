import { useState, type FormEvent } from 'react';
import OrderView from '@/components/OrderView';
import { Field } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { Order } from '@/lib/types';

export default function Track() {
  const [number, setNumber] = useState(''); const [email, setEmail] = useState('');
  const [order, setOrder] = useState<Order | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(''); setOrder(null);
    try { setOrder((await api<{ data: Order }>('track-order', { auth: 'none', query: { number: number.trim(), email: email.trim() } })).data); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); }
  };
  return (
    <div className="container-x py-12">
      <div className="mx-auto max-w-md">
        <h1 className="text-3xl font-semibold tracking-tight">Track your order</h1>
        <p className="mt-2 text-sm text-ink/60">Enter the order number from your confirmation email and the email you used at checkout.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Order number"><input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="SO-261130-ABCDE" required /></Field>
          <Field label="Email"><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Searching…' : 'Track order'}</button>
        </form>
      </div>
      {order && <div className="mt-12"><h2 className="mb-6 text-2xl font-semibold">Order {order.number}</h2><OrderView order={order} /></div>}
    </div>
  );
}
