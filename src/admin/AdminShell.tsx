import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api, errorMessage } from '@/lib/api';
import { storage } from '@/lib/storage';
import { useToast } from '@/context/ToastContext';
import type { User } from '@/lib/types';
import { ErrorBox, Field, PageLoader } from '@/components/ui';

type AdminUser = User & { permissions?: string[] };

const navigation = [
  { section: 'Overview', links: [{ label: 'Home', to: '/admin', permission: 'analytics.view', icon: 'home', end: true }, { label: 'Analytics', to: '/admin/analytics', permission: 'analytics.view', icon: 'chart' }] },
  { section: 'Sales', links: [{ label: 'Orders', to: '/admin/orders', permission: 'orders.view', icon: 'orders' }] },
  { section: 'Catalog', links: [{ label: 'Products', to: '/admin/products', permission: 'products.view', icon: 'products' }, { label: 'Inventory', to: '/admin/inventory', permission: 'inventory.view', icon: 'inventory' }] },
  { section: 'Customers', links: [{ label: 'Customers', to: '/admin/customers', permission: 'customers.view', icon: 'customers' }, { label: 'Support inbox', to: '/admin/support', permission: 'support.view', icon: 'support' }] },
  { section: 'Growth', links: [{ label: 'Discounts', to: '/admin/discounts', permission: 'discounts.view', icon: 'discounts' }, { label: 'Content & reviews', to: '/admin/content', permission: 'content.view', icon: 'content' }] },
  { section: 'Operations', links: [{ label: 'Payments', to: '/admin/payments', permission: 'payments.view', icon: 'payments' }, { label: 'Notifications', to: '/admin/notifications', permission: '', icon: 'notifications' }] },
  { section: 'Store', links: [{ label: 'Team & roles', to: '/admin/team', permission: 'roles.view', icon: 'team' }, { label: 'Settings', to: '/admin/settings', permission: 'settings.view', icon: 'settings' }, { label: 'Looks', to: '/admin/looks', permission: 'settings.view', icon: 'looks' }] },
];

function AdminIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
    orders: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h4" /></>,
    products: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9" /></>,
    inventory: <><path d="M4 7h16v13H4zM8 7V4h8v3" /><path d="M8 12h8M8 16h5" /></>,
    customers: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.2a3 3 0 010 5.6M17 14c2.3.8 4 3.2 4 6" /></>,
    support: <><path d="M4 13v-2a8 8 0 0116 0v2" /><path d="M4 13h3v6H6a2 2 0 01-2-2v-4ZM20 13h-3v6h1a2 2 0 002-2v-4ZM17 20c-1 1-2 1-4 1" /></>,
    discounts: <><path d="M20 13 13 20 3 10V4h6l11 9Z" /><circle cx="7" cy="8" r="1" /></>,
    content: <><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" /></>,
    payments: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    notifications: <><path d="M18 9a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    team: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 2.5-5 6-5s6 2 6 5M17 8h4M19 6v4M17 15c2.4.4 4 2.3 4 5" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19 13 2 1-2 4-2-1a8 8 0 01-2 1l-.5 2h-5L9 18a8 8 0 01-2-1l-2 1-2-4 2-1a8 8 0 010-2l-2-1 2-4 2 1a8 8 0 012-1l.5-2h5L15 6a8 8 0 012 1l2-1 2 4-2 1a8 8 0 010 2Z" /></>,
    looks: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0">{paths[name] ?? paths.home}</svg>;
}

export function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ user: User; token: string }>('auth/login', { method: 'POST', auth: 'none', body: { email, password, otp: needOtp ? otp : undefined, device_name: 'admin-dashboard' } });
      if (r.user.type !== 'staff') { setErr('This account is not a staff account.'); return; }
      storage.adminToken = r.token;
      navigate('/admin', { replace: true });
    } catch (x) {
      if (x instanceof ApiError && x.code === 'otp_required') setNeedOtp(true); else setErr(errorMessage(x));
    } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-mist p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div><p className="text-xs font-semibold uppercase tracking-[.2em] text-indigo-700">Roundneck commerce</p><h1 className="mt-2 text-xl font-semibold">Staff sign in</h1></div>
        <Field label="Email"><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password"><input type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
        {needOtp && <Field label="Authentication code"><input inputMode="numeric" autoFocus required className="input tracking-widest" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" autoComplete="one-time-code" /></Field>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <Link to="/" className="block text-center text-xs text-ink/50 underline">Back to store</Link>
      </form>
    </div>
  );
}

export function AdminShell() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [token, setToken] = useState(storage.adminToken);
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const me = useQuery({ queryKey: ['admin-me', token], enabled: !!token, retry: false, queryFn: async () => (await api<{ user: AdminUser }>('auth/me', { auth: 'staff' })).user });

  useEffect(() => {
    const out = () => { setToken(null); qc.clear(); };
    window.addEventListener('admin:expired', out);
    return () => window.removeEventListener('admin:expired', out);
  }, [qc]);

  if (!token) return <Navigate to="/admin/login" replace />;
  if (me.isLoading) return <PageLoader />;
  if (me.isError) return <div className="grid min-h-screen place-items-center bg-mist p-6"><div className="w-full max-w-md space-y-4"><ErrorBox error={me.error} retry={() => void me.refetch()} /><button className="btn btn-outline w-full" onClick={() => { storage.adminToken = null; setToken(null); }}>Sign out</button></div></div>;

  const permissions = me.data?.permissions;
  const logout = async () => {
    try {
      await api('auth/logout', { method: 'POST', auth: 'staff' });
    } catch (error) {
      toast(`Signed out locally; server sign-out could not be confirmed. ${errorMessage(error)}`, 'error');
    } finally {
      storage.adminToken = null;
      setToken(null);
      qc.clear();
    }
  };
  const searchProducts = (event: FormEvent) => {
    event.preventDefault();
    const q = search.trim();
    navigate(q ? `/admin/products?q=${encodeURIComponent(q)}` : '/admin/products');
    setSearch('');
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#17243c] text-white transition-transform duration-200 lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[68px] items-center gap-3 border-b border-white/10 px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-300 text-sm font-bold text-[#17243c]">{(me.data?.name ?? 'S').trim().slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0"><p className="truncate text-sm font-bold tracking-wide">{me.data?.name}</p><p className="truncate text-[11px] text-white/55">{me.data?.email}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-200">Staff workspace</p></div>
          <button className="ml-auto rounded-lg p-2 text-white/60 hover:bg-white/10 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation">×</button>
        </div>
        <nav className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {navigation.map((group) => {
            const links = group.links.filter((item) => !item.permission || !permissions || permissions.includes(item.permission));
            if (!links.length) return null;
            return <div key={group.section}><p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[.16em] text-white/35">{group.section}</p><div className="space-y-1">
              {links.map((item) => <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${isActive ? 'bg-indigo-300 text-[#142139] shadow-sm' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}><AdminIcon name={item.icon} />{item.label}</NavLink>)}
            </div></div>;
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs text-white/60 hover:bg-white/10 hover:text-white">↗ <span>View storefront</span></Link>
        </div>
      </aside>
      {menuOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={() => setMenuOpen(false)} />}
      <div className="min-h-screen lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><AdminIcon name="home" /></button>
          <form onSubmit={searchProducts} className="flex w-full max-w-lg items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-indigo-500 focus-within:bg-white">
            <AdminIcon name="chart" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" aria-label="Search products" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400" />
            <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400 sm:inline">↵</kbd>
          </form>
          <Link to="/admin/notifications" className="ml-auto rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications"><AdminIcon name="notifications" /></Link>
          <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex"><span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-900">{(me.data?.name ?? 'S').slice(0, 1).toUpperCase()}</span><span className="max-w-32 truncate text-xs font-semibold">{me.data?.name}</span></div>
          <button onClick={logout} className="rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Sign out">Sign out</button>
        </header>
        <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8"><Outlet context={{ user: me.data }} /></main>
      </div>
    </div>
  );
}
