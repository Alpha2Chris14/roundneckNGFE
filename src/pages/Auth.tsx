import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import GoogleButton from '@/components/GoogleButton';
import { Field } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, api, errorMessage } from '@/lib/api';

function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return <div className="container-x py-12"><div className="mx-auto max-w-sm"><h1 className="text-3xl font-semibold tracking-tight">{title}</h1>{sub && <p className="mt-2 text-sm text-ink/60">{sub}</p>}<div className="mt-6">{children}</div></div></div>;
}
const Or = () => <div className="my-5 flex items-center gap-3 text-xs text-ink/40"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>;

export function Login() {
  const { login, google } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from || '/account';
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState<ApiError | string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await login(email, password); navigate(from, { replace: true }); } catch (x) { setErr(x instanceof ApiError ? x : errorMessage(x)); } finally { setBusy(false); } };
  const msg = typeof err === 'string' ? err : err?.field('email') ?? err?.message;
  return (
    <Shell title="Sign in" sub="Welcome back.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" required className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="flex justify-between text-sm"><Link to="/forgot-password" className="underline">Forgot password?</Link><Link to="/register" className="underline">Create account</Link></div>
      </form>
      <Or />
      <GoogleButton onToken={async (t) => { try { await google(t); navigate(from, { replace: true }); } catch (x) { setErr(errorMessage(x)); } }} />
    </Shell>
  );
}

export function Register() {
  const { register, google } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', password_confirmation: '' });
  const [err, setErr] = useState<ApiError | null>(null); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await register({ ...f, phone: f.phone || undefined }); navigate('/account', { replace: true }); } catch (x) { setErr(x instanceof ApiError ? x : new ApiError(0, errorMessage(x))); } finally { setBusy(false); } };
  return (
    <Shell title="Create account" sub="Track orders and check out faster.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" error={err?.field('name')}><input required className="input" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Email" error={err?.field('email')}><input type="email" required className="input" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Phone (optional)" error={err?.field('phone')}><input type="tel" className="input" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Password (min 10 characters)" error={err?.field('password')}><input type="password" required minLength={10} className="input" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} /></Field>
        <Field label="Confirm password"><input type="password" required className="input" autoComplete="new-password" value={f.password_confirmation} onChange={(e) => set('password_confirmation', e.target.value)} /></Field>
        {err && !err.errors && <p className="text-sm text-red-600">{err.message}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="text-center text-sm">Already have an account? <Link to="/login" className="underline">Sign in</Link></p>
      </form>
      <Or />
      <GoogleButton onToken={async (t) => { try { await google(t); navigate('/account', { replace: true }); } catch (x) { setErr(new ApiError(0, errorMessage(x))); } }} />
    </Shell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState(''); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await api('auth/forgot-password', { method: 'POST', auth: 'none', body: { email } }); setDone(true); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } };
  return (
    <Shell title="Reset your password" sub="We’ll email you a link to choose a new password.">
      {done ? <p className="rounded-xl bg-green-50 p-4 text-sm text-green-900">If that email is registered, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="space-y-4"><Field label="Email"><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>{err && <p className="text-sm text-red-600">{err}</p>}<button className="btn btn-primary w-full" disabled={busy}>Send reset link</button></form>
      )}
    </Shell>
  );
}

export function Reset() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<ApiError | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api('auth/reset-password', { method: 'POST', auth: 'none', body: { token: sp.get('token'), email: sp.get('email'), password, password_confirmation: confirm } }); navigate('/login', { replace: true }); } catch (x) { setErr(x instanceof ApiError ? x : new ApiError(0, errorMessage(x))); } finally { setBusy(false); }
  };
  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" error={err?.field('password')}><input type="password" required minLength={10} className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Field label="Confirm password"><input type="password" required className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
        {err && <p className="text-sm text-red-600">{err.field('email') ?? err.message}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>Update password</button>
      </form>
    </Shell>
  );
}

export function EmailVerified() {
  return <Shell title="Email verified ✓" sub="Thanks! Your email is confirmed and any past guest orders are now in your account."><Link to="/account" className="btn btn-primary">Go to my account</Link></Shell>;
}
