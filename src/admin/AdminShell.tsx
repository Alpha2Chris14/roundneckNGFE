import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Field, PageLoader } from '@/components/ui';
import { ApiError, api, errorMessage } from '@/lib/api';
import { storage } from '@/lib/storage';
import type { User } from '@/lib/types';

export function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [otp, setOtp] = useState(''); const [needOtp, setNeedOtp] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api<{ user: User; token: string }>('auth/login', { method: 'POST', auth: 'none', body: { email, password, otp: needOtp ? otp : undefined, device_name: 'admin-dashboard' } });
      if (r.user.type !== 'staff') { setErr('This account is not a staff account.'); return; }
      storage.adminToken = r.token;
      navigate('/admin/looks', { replace: true });
    } catch (x) {
      if (x instanceof ApiError && x.code === 'otp_required') setNeedOtp(true); else setErr(errorMessage(x));
    } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-mist p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <h1 className="text-xl font-semibold">Staff sign in</h1>
        <Field label="Email"><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password"><input type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
        {needOtp && <Field label="Authentication code"><input inputMode="numeric" autoFocus required className="input tracking-widest" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" /></Field>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <Link to="/" className="block text-center text-xs text-ink/50 underline">Back to store</Link>
      </form>
    </div>
  );
}

export function AdminShell() {
  const qc = useQueryClient();
  const [token, setToken] = useState(storage.adminToken);
  const me = useQuery({ queryKey: ['admin-me', token], enabled: !!token, retry: false, queryFn: async () => (await api<{ user: User }>('auth/me', { auth: 'staff' })).user });
  useEffect(() => {
    const out = () => { setToken(null); qc.clear(); };
    window.addEventListener('admin:expired', out);
    return () => window.removeEventListener('admin:expired', out);
  }, [qc]);
  if (!token) return <Navigate to="/admin/login" replace />;
  if (me.isLoading) return <PageLoader />;
  const logout = async () => { try { await api('auth/logout', { method: 'POST', auth: 'staff' }); } catch { /* ignore */ } storage.adminToken = null; setToken(null); };
  return (
    <div className="min-h-screen bg-mist">
      <header className="flex h-14 items-center justify-between border-b border-line bg-white px-4">
        <div className="flex items-center gap-6"><span className="font-bold">Admin</span><Link to="/admin/looks" className="text-sm font-medium">Looks (runway)</Link><Link to="/" className="text-sm text-ink/50 hover:text-ink">View store ↗</Link></div>
        <div className="flex items-center gap-3 text-sm"><span className="hidden text-ink/60 sm:inline">{me.data?.name}</span><button onClick={logout} className="btn btn-outline py-1.5">Sign out</button></div>
      </header>
      <Outlet context={{ user: me.data }} />
    </div>
  );
}
