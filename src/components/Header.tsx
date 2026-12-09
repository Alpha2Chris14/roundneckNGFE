import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useTheme } from '@/context/ThemeContext';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import type { Category } from '@/lib/types';
import { IconBag, IconMenu, IconMoon, IconSearch, IconSun, IconUser, IconX } from './icons';

export default function Header() {
  const { store, currency, setCurrency } = useStore();
  const { theme, toggleTheme } = useTheme();
  const { count, setOpen } = useCart();
  const { signedIn } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const box = useRef<HTMLInputElement>(null);

  const cats = useQuery({ queryKey: ['categories'], queryFn: async () => (await api<{ data: Category[] }>('categories', { auth: 'none' })).data, staleTime: 10 * 60_000 });
  const suggest = useQuery({ queryKey: ['suggest', dq], enabled: dq.length >= 2, queryFn: async () => (await api<{ data: string[] }>('products/suggest', { auth: 'none', query: { q: dq } })).data });

  useEffect(() => { if (searching) box.current?.focus(); }, [searching]);

  // Lock page scroll while the mobile menu is open, and close it on Escape
  useEffect(() => {
    if (!menu) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const submit = (e: FormEvent, term = q) => { e.preventDefault(); if (term.trim()) { navigate(`/shop?q=${encodeURIComponent(term.trim())}`); setSearching(false); setQ(''); setMenu(false); } };

  const nav = (store?.settings.navigation?.length ? store.settings.navigation.map((n) => ({ label: n.label, to: n.url })) : (cats.data ?? []).slice(0, 6).map((c) => ({ label: c.name, to: `/shop?category=${c.slug}` })));
  const announcement = store?.settings.announcement;
  const brandName = store?.name && store.name !== 'My Store' ? store.name : 'Roundneckng';
  const closeMenu = () => setMenu(false);
  const mobileLink = 'rounded-lg px-2 py-3 hover:bg-mist';

  return (
    <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur">
      {announcement && <div className="bg-ink px-4 py-2 text-center text-xs font-medium text-white">{announcement}</div>}
      <div className="container-x flex h-16 items-center gap-2 border-b border-line sm:gap-4">
        <button className="md:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><IconMenu /></button>
        <Link to="/" className="flex items-center gap-1.5 text-base font-bold tracking-tight sm:gap-2 sm:text-lg">
          {store?.settings.logo_url
            ? <img src={store.settings.logo_url} alt={store.name} className="h-7" />
            : <><img src="/brand-mark.png" alt="" className="brand-mark h-7 w-6 object-contain sm:h-8 sm:w-7" /><span>{brandName}</span></>}
        </Link>
        <nav className="ml-6 hidden items-center gap-6 text-sm font-medium md:flex">
          <NavLink to="/shop" className={({ isActive }) => (isActive ? 'text-ink' : 'text-ink/65 hover:text-ink')}>Shop</NavLink>
          <a href="/#shop-the-look" className="text-ink/65 hover:text-ink">Shop the look</a>
          {nav.map((n) => <Link key={n.to + n.label} to={n.to} className="text-ink/65 hover:text-ink">{n.label}</Link>)}
          <Link to="/blog" className="text-ink/65 hover:text-ink">Journal</Link>
        </nav>

        <div className="ml-auto flex items-center gap-0 sm:gap-3">
          <button onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} className="grid h-8 w-8 place-items-center sm:h-10 sm:w-10">
            {theme === 'light' ? <IconMoon /> : <IconSun />}
          </button>
          {searching ? (
            <form onSubmit={submit} className="relative">
              <input ref={box} value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => setSearching(false), 150)} placeholder="Search products" className="input w-44 sm:w-64" aria-label="Search products" />
              {!!suggest.data?.length && (
                <ul className="absolute right-0 top-11 z-50 w-full rounded-xl border border-line bg-white py-1 shadow-lg">
                  {suggest.data.map((s) => <li key={s}><button type="button" onMouseDown={(e) => submit(e as unknown as FormEvent, s)} className="block w-full px-3 py-2 text-left text-sm hover:bg-mist">{s}</button></li>)}
                </ul>
              )}
            </form>
          ) : <button onClick={() => setSearching(true)} aria-label="Search" className="grid h-8 w-8 place-items-center sm:h-10 sm:w-10"><IconSearch /></button>}

          {store && store.currencies.length > 1 && (
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" className="hidden rounded-lg border border-line bg-white px-2 py-1.5 text-xs font-medium sm:block">
              {[store.base_currency, ...store.currencies.map((c) => c.code).filter((c) => c !== store.base_currency)].map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          <Link to={signedIn ? '/account' : '/login'} aria-label="Account" className="hidden h-10 w-10 place-items-center sm:grid"><IconUser /></Link>
          <button onClick={() => setOpen(true)} data-cart-target aria-label={`Cart, ${count} items`} className="relative grid h-8 w-8 place-items-center sm:h-10 sm:w-10">
            <IconBag />
            {count > 0 && <span className="absolute right-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[10px] font-bold text-white">{count}</span>}
          </button>
        </div>
      </div>

      {/* Portaled to <body> so backdrop-blur on the header can't trap this fixed overlay */}
      {menu && createPortal(
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-paper text-ink md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            <span className="text-lg font-bold">{brandName}</span>
            <button onClick={closeMenu} aria-label="Close menu"><IconX /></button>
          </div>
          <nav className="flex flex-col gap-1 p-4 text-lg font-medium">
            <Link onClick={closeMenu} to="/shop" className={mobileLink}>Shop all</Link>
            <a onClick={closeMenu} href="/#shop-the-look" className={mobileLink}>Shop the look</a>
            <Link onClick={closeMenu} to={signedIn ? '/account' : '/login'} className={mobileLink}>My account</Link>
            {nav.map((n) => <Link key={n.to + n.label} onClick={closeMenu} to={n.to} className={mobileLink}>{n.label}</Link>)}
            <Link onClick={closeMenu} to="/blog" className={mobileLink}>Journal</Link>
            <Link onClick={closeMenu} to="/track" className={mobileLink}>Track order</Link>
            {store && store.currencies.length > 1 && (
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input mt-4 w-40" aria-label="Currency">
                {[store.base_currency, ...store.currencies.map((c) => c.code).filter((c) => c !== store.base_currency)].map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </nav>
        </div>,
        document.body
      )}
    </header>
  );
}