import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Empty, ErrorBox, Field, PageLoader, StatusBadge } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api, errorMessage } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import type { Address, Paged } from '@/lib/types';
import { IconBag, IconStar, IconUser } from '@/components/icons';
import { MapAddressSelector } from '@/components/MapAddressSelector';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { signedIn, loading } = useAuth();
  const loc = useLocation();
  if (!signedIn) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (loading) return <PageLoader />;
  return <>{children}</>;
}

export function AccountLayout() {
  const { user, logout } = useAuth();
  const linkStyle = ({ isActive }: { isActive: boolean }) => `flex min-w-0 flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] font-semibold transition sm:min-w-[66px] sm:text-xs lg:w-full lg:px-1 ${isActive ? 'bg-violet-100 text-violet-900' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-900'}`;
  const avatar = (user?.name ?? user?.email ?? 'A').trim().slice(0, 1).toUpperCase();
  return (
    <div className="container-x py-5 sm:py-8">
      {user && !user.email_verified && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Please verify your email address. Check your inbox for the confirmation link. <button className="ml-1 font-semibold underline" onClick={() => api('auth/email/resend', { method: 'POST' }).catch(() => undefined)}>Resend link</button></p>}
      <div className="overflow-hidden rounded-[26px] border border-slate-200 bg-[#f2f3f4] shadow-sm">
        <div className="grid min-h-[620px] lg:grid-cols-[82px_minmax(0,1fr)]">
          <aside className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 bg-white px-3 py-2 lg:flex-col lg:justify-start lg:border-b-0 lg:border-r lg:px-2 lg:py-5">
            <Link to="/" aria-label="Roundneck home" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-900 text-sm font-black text-white">R</Link>
            <nav aria-label="Account navigation" className="no-scrollbar flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto lg:mt-7 lg:flex-col lg:justify-start lg:gap-2">
              <NavLink end to="/account" className={linkStyle}><IconUser width={19} height={19} /><span>Dashboard</span></NavLink>
              <NavLink to="/shop" className={linkStyle}><IconBag width={19} height={19} /><span>Products</span></NavLink>
              <Link to="/account#favorites" className={linkStyle({ isActive: false })}><IconStar width={19} height={19} /><span>Favorites</span></Link>
              <NavLink to="/account/orders" className={linkStyle}><IconBag width={19} height={19} /><span>My orders</span></NavLink>
              <NavLink to="/account/addresses" className={linkStyle}><span aria-hidden="true">⌖</span><span>Addresses</span></NavLink>
              <NavLink to="/account/profile" className={linkStyle}><IconUser width={19} height={19} /><span>Profile</span></NavLink>
            </nav>
            <div className="flex min-w-0 items-center gap-2 lg:mt-auto lg:w-full lg:flex-col lg:gap-1">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-900">{avatar}</span>
              <span className="hidden max-w-[74px] text-center text-[10px] leading-3 text-slate-700 lg:block">{user?.name ?? 'Account'}</span>
              <span className="hidden max-w-[74px] break-all text-center text-[8px] leading-3 text-slate-500 lg:block">{user?.email}</span>
              <button onClick={logout} className="text-[10px] font-medium text-slate-500 hover:text-violet-900">Sign out</button>
            </div>
          </aside>
          <main className="min-w-0 p-4 sm:p-6 lg:p-8"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}

interface OrderRow { number: string; status: string; payment_status: string; total: number; currency: string; placed_at: string; item_count: number }
export function AccountOrders() {
  const { format } = useStore();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['orders', page], queryFn: () => api<{ data: OrderRow[]; meta: Paged }>('orders', { query: { page } }) });
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <ErrorBox error={q.error} />;
  if (!q.data?.data.length) return <Empty title="No orders yet"><Link to="/shop" className="btn btn-primary mt-2">Start shopping</Link></Empty>;
  return (
    <div className="space-y-3">
      {q.data.data.map((o) => (
        <Link key={o.number} to={`/orders/${o.number}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 transition hover:border-ink">
          <div><p className="font-medium">{o.number}</p><p className="text-xs text-ink/50">{new Date(o.placed_at).toLocaleDateString()} · {o.item_count} item{o.item_count === 1 ? '' : 's'}</p></div>
          <div className="flex items-center gap-3"><StatusBadge value={o.status} /><StatusBadge value={o.payment_status} /><span className="font-semibold">{format(o.total, o.currency)}</span></div>
        </Link>
      ))}
      {q.data.meta.last_page > 1 && <div className="flex justify-center gap-3 pt-4"><button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn btn-outline" disabled={page >= q.data.meta.last_page} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  );
}

const blank: Address = { label: '', first_name: '', last_name: '', phone: '', line1: '', line2: '', city: '', region: '', postal_code: '', country: 'NG', is_default_shipping: false };
export function AccountAddresses() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ['addresses'], queryFn: async () => (await api<{ data: Address[] }>('addresses')).data });
  const [edit, setEdit] = useState<Address | null>(null); const [err, setErr] = useState<ApiError | null>(null);
  const save = useMutation({
    mutationFn: (a: Address) => (a.id ? api(`addresses/${a.id}`, { method: 'PUT', body: a }) : api('addresses', { method: 'POST', body: a })),
    onSuccess: () => { setEdit(null); setErr(null); qc.invalidateQueries({ queryKey: ['addresses'] }); toast('Address saved'); },
    onError: (e) => { if (e instanceof ApiError) setErr(e); toast(errorMessage(e), 'error'); },
  });
  const del = useMutation({ mutationFn: (id: number) => api(`addresses/${id}`, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }) });
  const set = (k: keyof Address, v: string | boolean) => setEdit((a) => (a ? { ...a, [k]: v } : a));
  if (q.isLoading) return <PageLoader />;
  return (
    <div>
      <div className="mb-4 flex justify-end"><button className="btn btn-primary" onClick={() => { setErr(null); setEdit({ ...blank }); }}>Add address</button></div>
      {q.data?.length === 0 && !edit && <Empty title="No saved addresses" />}
      <div className="grid gap-4 md:grid-cols-2">
        {q.data?.map((a) => (
          <div key={a.id} className="card p-4 text-sm">
            <p className="font-medium">{a.label || 'Address'} {a.is_default_shipping && <span className="ml-1 rounded-full bg-mist px-2 py-0.5 text-xs">Default</span>}</p>
            <p className="mt-1 text-ink/70">{a.first_name} {a.last_name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}{a.region ? `, ${a.region}` : ''} {a.postal_code}<br />{COUNTRIES.find((c) => c.code === a.country)?.name ?? a.country}</p>
            <div className="mt-3 flex gap-3"><button className="underline" onClick={() => { setErr(null); setEdit(a); }}>Edit</button><button className="text-red-700 underline" onClick={() => a.id && window.confirm('Delete this address?') && del.mutate(a.id)}>Delete</button></div>
          </div>
        ))}
      </div>
      {edit && (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(edit); }} className="card mt-6 grid gap-3 p-5 sm:grid-cols-2">
          <p className="font-semibold sm:col-span-2">{edit.id ? 'Edit address' : 'New address'}</p>
          <Field label="Label (e.g. Home)"><input className="input" value={edit.label ?? ''} onChange={(e) => set('label', e.target.value)} /></Field>
          <Field label="Phone"><input className="input" value={edit.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="First name" error={err?.field('first_name')}><input required className="input" value={edit.first_name} onChange={(e) => set('first_name', e.target.value)} /></Field>
          <Field label="Last name" error={err?.field('last_name')}><input required className="input" value={edit.last_name} onChange={(e) => set('last_name', e.target.value)} /></Field>
          <div className="sm:col-span-2"><MapAddressSelector value={edit} onChange={(location) => setEdit((current) => current ? { ...current, ...location } : current)} /></div>
          <div className="sm:col-span-2"><Field label="Address" error={err?.field('line1')}><input required className="input" value={edit.line1} onChange={(e) => set('line1', e.target.value)} /></Field></div>
          <Field label="City" error={err?.field('city')}><input required className="input" value={edit.city} onChange={(e) => set('city', e.target.value)} /></Field>
          <Field label="State / region"><input className="input" value={edit.region ?? ''} onChange={(e) => set('region', e.target.value)} /></Field>
          <Field label="Postal code"><input className="input" value={edit.postal_code ?? ''} onChange={(e) => set('postal_code', e.target.value)} /></Field>
          <Field label="Country"><select className="input" value={edit.country} onChange={(e) => set('country', e.target.value)}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!edit.is_default_shipping} onChange={(e) => set('is_default_shipping', e.target.checked)} /> Use as my default delivery address</label>
          <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary" disabled={save.isPending}>Save</button><button type="button" className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
    </div>
  );
}

interface Session { id: number; name: string; last_used_at: string | null; created_at: string; current: boolean }
export function AccountProfile() {
  const { user, logout } = useAuth(); const qc = useQueryClient(); const { toast } = useToast();
  const [name, setName] = useState(user?.name ?? ''); const [phone, setPhone] = useState(user?.phone ?? ''); const [mk, setMk] = useState(!!user?.marketing_opt_in);
  useEffect(() => { if (user) { setName(user.name); setPhone(user.phone ?? ''); setMk(user.marketing_opt_in); } }, [user]);
  const [perr, setPerr] = useState<ApiError | null>(null);
  const [cur, setCur] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [pwerr, setPwerr] = useState<ApiError | null>(null);
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: async () => (await api<{ data: Session[] }>('auth/sessions')).data });

  const saveProfile = async (e: FormEvent) => { e.preventDefault(); setPerr(null); try { await api('auth/me', { method: 'PUT', body: { name, phone: phone || null, marketing_opt_in: mk } }); qc.invalidateQueries({ queryKey: ['me'] }); toast('Profile updated'); } catch (x) { if (x instanceof ApiError) setPerr(x); toast(errorMessage(x), 'error'); } };
  const changePw = async (e: FormEvent) => { e.preventDefault(); setPwerr(null); try { await api('auth/password', { method: 'PUT', body: { current_password: cur, password: pw, password_confirmation: pw2 } }); setCur(''); setPw(''); setPw2(''); toast('Password changed. Other devices were signed out.'); qc.invalidateQueries({ queryKey: ['sessions'] }); } catch (x) { if (x instanceof ApiError) setPwerr(x); } };
  const revoke = async (id: number) => { await api(`auth/sessions/${id}`, { method: 'DELETE' }); qc.invalidateQueries({ queryKey: ['sessions'] }); };
  const del = async () => {
    const password = window.prompt('This permanently deletes your account. Enter your password to confirm:');
    if (!password) return;
    try { await api('auth/me', { method: 'DELETE', body: { password } }); toast('Account deleted'); await logout(); } catch (x) { toast(errorMessage(x), 'error'); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form onSubmit={saveProfile} className="card space-y-3 p-5"><p className="font-semibold">Profile</p>
        <Field label="Name" error={perr?.field('name')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Phone" error={perr?.field('phone')}><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mk} onChange={(e) => setMk(e.target.checked)} /> Email me news and offers</label>
        <button className="btn btn-primary">Save changes</button>
      </form>
      <form onSubmit={changePw} className="card space-y-3 p-5"><p className="font-semibold">Change password</p>
        <Field label="Current password" error={pwerr?.field('current_password')}><input type="password" className="input" value={cur} onChange={(e) => setCur(e.target.value)} required autoComplete="current-password" /></Field>
        <Field label="New password" error={pwerr?.field('password')}><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={10} autoComplete="new-password" /></Field>
        <Field label="Confirm new password"><input type="password" className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" /></Field>
        <button className="btn btn-primary">Change password</button>
      </form>
      <div className="card p-5"><p className="mb-3 font-semibold">Devices</p>
        <ul className="divide-y divide-line text-sm">{sessions.data?.map((s) => <li key={s.id} className="flex items-center justify-between py-2.5"><span>{s.name} {s.current && <b className="ml-1 text-xs text-green-700">this device</b>}<span className="block text-xs text-ink/45">Last used {s.last_used_at ? new Date(s.last_used_at).toLocaleString() : 'never'}</span></span>{!s.current && <button className="text-xs underline" onClick={() => revoke(s.id)}>Sign out</button>}</li>)}</ul></div>
      <div className="card border-red-200 p-5"><p className="font-semibold text-red-700">Delete account</p><p className="mt-1 text-sm text-ink/60">Your personal details are erased. Order records are kept for tax and legal reasons.</p><button onClick={del} className="btn btn-outline mt-3 text-red-700">Delete my account</button></div>
    </div>
  );
}
