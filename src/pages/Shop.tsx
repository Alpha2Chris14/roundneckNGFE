import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import ProductCard from '@/components/ProductCard';
import { IconArrowUp, IconFilter, IconX } from '@/components/icons';
import { Empty, ErrorBox, Skeleton } from '@/components/ui';
import { useStore } from '@/context/StoreContext';
import { api } from '@/lib/api';
import { toMajor, toMinor } from '@/lib/money';
import type { Facets, Paged, ProductCard as Card } from '@/lib/types';

interface ListRes { data: Card[]; meta: Paged; facets?: Facets }
const SORTS = [['relevance', 'Featured'], ['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['best_selling', 'Best selling']];

export default function Shop() {
  const [sp, setSp] = useSearchParams();
  const { currency, store, format } = useStore();
  const [drawer, setDrawer] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const dec = store?.currencies.find((c) => c.code === currency)?.decimals ?? 2;

  useEffect(() => {
    const updateBackToTop = () => setShowBackToTop(window.scrollY > 480);
    updateBackToTop();
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    return () => window.removeEventListener('scroll', updateBackToTop);
  }, []);

  // options are kept in the URL as  o.Size=M,L
  const options = useMemo(() => {
    const o: Record<string, string[]> = {};
    sp.forEach((v, k) => { if (k.startsWith('o.')) o[k.slice(2)] = v.split(',').filter(Boolean); });
    return o;
  }, [sp]);
  const params = {
    q: sp.get('q') || undefined, category: sp.get('category') || undefined, sort: sp.get('sort') || 'relevance', page: Number(sp.get('page') || 1), per_page: 24,
    in_stock: sp.get('in_stock') ? 1 : undefined, on_sale: sp.get('on_sale') ? 1 : undefined,
    min_price: sp.get('min') ? toMinor(sp.get('min') as string, dec) : undefined, max_price: sp.get('max') ? toMinor(sp.get('max') as string, dec) : undefined,
    options: Object.keys(options).length ? options : undefined,
  };
  const list = useQuery({ queryKey: ['products', currency, params], placeholderData: keepPreviousData, queryFn: () => api<ListRes>('products', { auth: 'none', query: params }) });

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v === null || v === '' ? next.delete(k) : next.set(k, v)));
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };
  const toggleOption = (name: string, value: string) => {
    const cur = new Set(options[name] ?? []);
    cur.has(value) ? cur.delete(value) : cur.add(value);
    set({ [`o.${name}`]: [...cur].join(',') || null });
  };
  const activeCount = [...sp.keys()].filter((k) => !['page', 'sort'].includes(k)).length;
  const f = list.data?.facets;

  const Filters = (
    <div className="space-y-7">
      {f && f.categories.length > 0 && (
        <div><p className="label">Category</p><ul className="space-y-1.5 text-sm">
          <li><button onClick={() => set({ category: null })} className={!params.category ? 'font-semibold' : 'text-ink/65'}>All</button></li>
          {f.categories.map((c) => <li key={c.id}><button onClick={() => set({ category: c.slug })} className={params.category === c.slug ? 'font-semibold' : 'text-ink/65 hover:text-ink'}>{c.name} <span className="text-ink/35">({c.count})</span></button></li>)}
        </ul></div>
      )}
      {f && Object.entries(f.options).map(([name, values]) => (
        <div key={name}><p className="label">{name}</p>
          <div className="flex flex-wrap gap-2">
            {values.map((v) => {
              const on = options[name]?.includes(v.value);
              return v.swatch
                ? <button key={v.value} onClick={() => toggleOption(name, v.value)} aria-pressed={on} title={`${v.value} (${v.count})`} className={`h-8 w-8 rounded-full border-2 ${on ? 'border-ink' : 'border-line'}`} style={{ background: v.swatch }} aria-label={v.value} />
                : <button key={v.value} onClick={() => toggleOption(name, v.value)} aria-pressed={on} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink'}`}>{v.value} <span className="opacity-50">{v.count}</span></button>;
            })}
          </div></div>
      ))}
      {f?.price_range.min != null && (
        <div><p className="label">Price ({currency})</p>
          <div className="flex items-center gap-2">
            <input className="input" inputMode="decimal" placeholder={toMajor(f.price_range.min, dec)} defaultValue={sp.get('min') ?? ''} onBlur={(e) => set({ min: e.target.value || null })} aria-label="Minimum price" />
            <span className="text-ink/40">–</span>
            <input className="input" inputMode="decimal" placeholder={toMajor(f.price_range.max ?? 0, dec)} defaultValue={sp.get('max') ?? ''} onBlur={(e) => set({ max: e.target.value || null })} aria-label="Maximum price" />
          </div>
          <p className="mt-1 text-xs text-ink/45">{format(f.price_range.min)} – {format(f.price_range.max)}</p></div>
      )}
      <div className="space-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!sp.get('in_stock')} onChange={(e) => set({ in_stock: e.target.checked ? '1' : null })} /> In stock only</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!sp.get('on_sale')} onChange={(e) => set({ on_sale: e.target.checked ? '1' : null })} /> On sale</label>
      </div>
      {activeCount > 0 && <button onClick={() => setSp({}, { replace: true })} className="text-sm underline">Clear all filters</button>}
    </div>
  );

  return (
    <div className="container-x py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{params.q ? `Results for “${params.q}”` : params.category ? (f?.categories.find((c) => c.slug === params.category)?.name ?? 'Shop') : 'Shop all'}</h1>
          {list.data && <p className="mt-1 text-sm text-ink/55">{list.data.meta.total} products</p>}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDrawer(true)} className="btn btn-outline lg:hidden"><IconFilter width={16} height={16} />Filters{activeCount ? ` (${activeCount})` : ''}</button>
          <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} aria-controls="shop-filters" className="btn btn-outline hidden lg:inline-flex"><IconFilter width={16} height={16} />{filtersOpen ? 'Hide filters' : 'Show filters'}</button>
          <select value={params.sort} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort" className="rounded-full border border-line bg-white px-4 py-2.5 text-sm">{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
      </div>

      <div className={`grid gap-10 ${filtersOpen ? 'lg:grid-cols-[240px_minmax(0,1fr)]' : 'lg:grid-cols-1'}`}>
        <aside id="shop-filters" aria-hidden={!filtersOpen} className={`sticky top-24 hidden max-h-[calc(100svh_-_7rem)] self-start overflow-y-auto overscroll-contain pr-2 ${filtersOpen ? 'lg:block' : 'lg:hidden'}`}>{Filters}</aside>
        <div>
          {list.isError && <ErrorBox error={list.error} retry={() => list.refetch()} />}
          {list.isLoading && <div className="grid grid-cols-2 gap-4 md:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>}
          {list.data && list.data.data.length === 0 && <Empty title="No products match your filters">Try removing a filter or searching for something else.</Empty>}
          <div className={`grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 ${list.isFetching ? 'opacity-70' : ''}`}>{list.data?.data.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          {list.data && list.data.meta.last_page > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button disabled={params.page <= 1} onClick={() => set({ page: String(params.page - 1) })} className="btn btn-outline">Previous</button>
              <span className="text-sm text-ink/60">Page {list.data.meta.current_page} of {list.data.meta.last_page}</span>
              <button disabled={params.page >= list.data.meta.last_page} onClick={() => set({ page: String(params.page + 1) })} className="btn btn-outline">Next</button>
            </div>
          )}
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-80 max-w-[90%] overflow-y-auto bg-white p-5">
            <div className="mb-5 flex items-center justify-between"><h2 className="font-semibold">Filters</h2><button onClick={() => setDrawer(false)} aria-label="Close filters"><IconX /></button></div>
            {Filters}
            <button onClick={() => setDrawer(false)} className="btn btn-primary mt-8 w-full">Show {list.data?.meta.total ?? ''} products</button>
          </div>
        </div>
      )}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-20 right-4 z-[45] grid h-11 w-11 place-items-center rounded-full bg-ink text-white shadow-xl transition hover:-translate-y-0.5 sm:bottom-24 sm:right-6"
        >
          <IconArrowUp />
        </button>
      )}
    </div>
  );
}
