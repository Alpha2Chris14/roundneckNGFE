import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import ProductCard from '@/components/ProductCard';
import { IconArrowLeft, IconArrowRight, IconMinus, IconPlus, IconStar, IconX } from '@/components/icons';
import { Price } from '@/components/Price';
import { ErrorBox, PageLoader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api, errorMessage } from '@/lib/api';
import { track } from '@/lib/analytics';
import type { ProductCard as Card, ProductDetail, Review } from '@/lib/types';

export default function Product() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { currency } = useStore();
  const { add } = useCart();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['product', slug, currency], retry: false, queryFn: async () => (await api<{ data: ProductDetail }>(`products/${slug}`, { auth: 'none' })).data });
  const product = q.data;
  const [sel, setSel] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [busy, setBusy] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const descriptionTrigger = useRef<HTMLButtonElement>(null);
  const descriptionClose = useRef<HTMLButtonElement>(null);

  // renamed product: the API answers 301 with the new slug
  useEffect(() => {
    const e = q.error;
    if (e instanceof ApiError && e.status === 301 && typeof e.data?.redirect_to === 'string') navigate(`/p/${e.data.redirect_to}`, { replace: true });
  }, [q.error, navigate]);

  // start on the first in-stock variant
  useEffect(() => {
    if (!product) return;
    const first = product.variants.find((v) => v.in_stock) ?? product.variants[0];
    setSel(first ? { ...first.option_values } : {}); setQty(product.min_per_order || 1); setImg(0);
    track('product_view', { product_id: product.id });
    document.title = product.seo.title;
    let meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
    meta.content = product.seo.description;
    const ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.text = JSON.stringify(product.seo.json_ld); document.head.appendChild(ld);
    return () => { ld.remove(); };
  }, [product]);

  const variant = useMemo(() => {
    if (!product) return undefined;
    if (!product.options.length) return product.variants[0];
    return product.variants.find((v) => product.options.every((o) => v.option_values[o.name] === sel[o.name]));
  }, [product, sel]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const vi = variant?.images ?? [];
    return vi.length ? vi : product.images.map((i) => ({ url: i.url, alt: i.alt }));
  }, [product, variant]);
  useEffect(() => setImg(0), [variant?.id]);
  useEffect(() => {
    if (!descriptionOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDescriptionOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    descriptionClose.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      descriptionTrigger.current?.focus();
    };
  }, [descriptionOpen]);

  const status = (name: string, value: string): 'ok' | 'soldout' | 'none' => {
    if (!product) return 'none';
    const match = product.variants.filter((v) => v.option_values[name] === value && product.options.every((o) => o.name === name || !sel[o.name] || v.option_values[o.name] === sel[o.name]));
    if (!match.length) return 'none';
    return match.some((v) => v.in_stock) ? 'ok' : 'soldout';
  };
  const pick = (name: string, value: string) => {
    if (!product) return;
    const next = { ...sel, [name]: value };
    // if the combination does not exist, jump to the closest existing variant for the chosen value
    if (!product.variants.some((v) => product.options.every((o) => v.option_values[o.name] === next[o.name]))) {
      const fallback = product.variants.find((v) => v.option_values[name] === value && v.in_stock) ?? product.variants.find((v) => v.option_values[name] === value);
      if (fallback) { setSel({ ...fallback.option_values }); return; }
    }
    setSel(next);
  };

  const maxQty = product ? Math.min(product.max_per_order ?? 99, variant?.low_stock ?? 99) : 99;
  const onAdd = async (sourceElement: HTMLButtonElement) => {
    if (!variant || !product) return;
    setBusy(true);
    try { await add(variant.id, qty, product.id, gallery[img]?.url, sourceElement); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); }
  };
  const moveImage = (direction: -1 | 1) => {
    if (!gallery.length) return;
    setImg((current) => (current + direction + gallery.length) % gallery.length);
  };

  if (q.isLoading) return <PageLoader />;
  if (q.error instanceof ApiError && q.error.status === 301) return <PageLoader />;
  if (q.isError) return <div className="container-x py-20"><ErrorBox error={q.error} /></div>;
  if (!product) return null;

  return (
    <div className="container-x py-6 md:py-10">
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-16" data-cart-source>

        {/* GALLERY */}
        <div className="flex flex-col-reverse gap-3 md:sticky md:top-24 md:flex-row md:self-start">
          {gallery.length > 1 && (
            <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto md:max-h-[calc(100svh-8rem)] md:w-20 md:flex-col md:overflow-y-auto md:overflow-x-hidden">
              {gallery.map((g, i) => (
                <button
                  key={`${g.url}-${i}`}
                  type="button"
                  onClick={() => setImg(i)}
                  aria-label={`Image ${i + 1}`}
                  aria-pressed={i === img}
                  className={`h-24 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-mist transition ${i === img ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'}`}
                >
                  <img src={g.url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain p-1" />
                </button>
              ))}
            </div>
          )}

          {/* absolute inset-0 pins the image to the frame so object-contain shows the WHOLE picture */}
          <div className="relative aspect-[4/5] max-h-[calc(100svh-8rem)] min-w-0 flex-1 overflow-hidden rounded-3xl bg-mist">
            {gallery[img] ? (
              <img
                src={gallery[img].url}
                alt={gallery[img].alt ?? product.name}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-contain p-4"
              />
            ) : (
              <div className="grid h-full place-items-center text-ink/30">No image</div>
            )}
            {gallery.length > 1 && <>
              <button type="button" onClick={() => moveImage(-1)} aria-label="Previous product image" className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow transition hover:bg-white"><IconArrowLeft /></button>
              <button type="button" onClick={() => moveImage(1)} aria-label="Next product image" className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow transition hover:bg-white"><IconArrowRight /></button>
              <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-ink">{img + 1} / {gallery.length}</span>
            </>}
          </div>
        </div>

        {/* DETAILS (no inner scroll: the page scrolls normally) */}
        <div className="md:py-2">
          <nav className="mb-6 text-xs text-ink/55">
            <Link to="/shop" className="hover:text-ink">Shop</Link>
            {product.categories[0] && <> / <Link to={`/shop?category=${product.categories[0].slug}`} className="hover:text-ink">{product.categories[0].name}</Link></>}
            {' / '}<span className="text-ink">{product.name}</span>
          </nav>

          {product.brand && <p className="text-xs font-semibold uppercase tracking-widest text-ink/50">{product.brand.name}</p>}
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">{product.name}</h1>
          {product.rating.count > 0 && (
            <p className="mt-2 flex items-center gap-1 text-sm text-ink/70">
              <IconStar filled width={16} height={16} />{product.rating.avg.toFixed(1)} <span className="text-ink/45">({product.rating.count})</span>
            </p>
          )}
          <p className="mt-4 text-2xl font-medium">
            {variant ? <Price price={variant.price} original={variant.original_price} currency={variant.currency} /> : <span className="text-ink/50">Unavailable</span>}
          </p>
          {product.short_description && <p className="mt-4 leading-relaxed text-ink/70">{product.short_description}</p>}

          {/* OPTIONS */}
          {product.options.length > 0 && (
            <div className="mt-6 space-y-6 border-t border-line pt-6">
              {product.options.map((o) => (
                <div key={o.name}>
                  <p className="label">{o.name}: <span className="font-semibold normal-case text-ink">{sel[o.name]}</span></p>
                  <div className="flex flex-wrap gap-2">
                    {o.values.map((v) => {
                      const s = status(o.name, v.value);
                      const on = sel[o.name] === v.value;
                      if (v.swatch) return (
                        <button
                          key={v.value}
                          type="button"
                          onClick={() => pick(o.name, v.value)}
                          disabled={s === 'none'}
                          aria-label={`${v.value}${s === 'soldout' ? ' (sold out)' : ''}`}
                          aria-pressed={on}
                          title={v.value}
                          className={`relative h-10 w-10 rounded-full border-2 p-0.5 transition ${on ? 'border-ink' : 'border-line hover:border-ink/50'} ${s === 'none' ? 'opacity-30' : ''}`}
                        >
                          <span className="block h-full w-full rounded-full border border-black/10" style={{ background: v.swatch }} />
                          {s === 'soldout' && <span className="absolute inset-0 grid place-items-center text-lg text-ink/60">/</span>}
                        </button>
                      );
                      return (
                        <button
                          key={v.value}
                          type="button"
                          onClick={() => pick(o.name, v.value)}
                          disabled={s === 'none'}
                          aria-pressed={on}
                          className={`min-w-[3rem] rounded-full border px-4 py-2 text-sm font-medium transition ${on ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink'} ${s === 'none' ? 'cursor-not-allowed opacity-30' : ''} ${s === 'soldout' && !on ? 'text-ink/40 line-through' : ''}`}
                        >
                          {v.value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {variant && variant.low_stock && <p className="mt-4 text-sm font-medium text-amber-700">Only {variant.low_stock} left</p>}

          {/* QUANTITY + ADD TO CART */}
          <div className="mt-6 flex items-center gap-3">
            <div className="flex items-center rounded-full border border-line">
              <button type="button" className="grid h-12 w-11 place-items-center disabled:opacity-30" disabled={qty <= (product.min_per_order || 1)} onClick={() => setQty((x) => x - 1)} aria-label="Decrease quantity"><IconMinus width={16} height={16} /></button>
              <span className="w-8 text-center" aria-live="polite">{qty}</span>
              <button type="button" className="grid h-12 w-11 place-items-center disabled:opacity-30" disabled={qty >= maxQty} onClick={() => setQty((x) => x + 1)} aria-label="Increase quantity"><IconPlus width={16} height={16} /></button>
            </div>
            <button
              type="button"
              onClick={(event) => onAdd(event.currentTarget)}
              disabled={!variant || !variant.in_stock || busy}
              className="btn btn-primary h-12 flex-1 text-base"
            >
              {!variant ? 'Choose options' : variant.in_stock ? (busy ? 'Adding…' : 'Add to cart') : 'Sold out'}
            </button>
          </div>

          {/* META */}
          {(product.min_per_order > 1 || variant) && (
            <div className="mt-6 space-y-1 border-t border-line pt-5 text-xs text-ink/50">
              {product.min_per_order > 1 && <p>Minimum order: {product.min_per_order}</p>}
              {variant && <p>SKU {variant.sku}</p>}
            </div>
          )}

          {product.description && (
            <button
              type="button"
              ref={descriptionTrigger}
              onClick={() => setDescriptionOpen(true)}
              className="mt-5 text-left text-sm font-medium underline underline-offset-4"
            >
              Read more
            </button>
          )}
        </div>
      </div>

      {descriptionOpen && product.description && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/55 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDescriptionOpen(false);
        }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`product-description-title-${product.id}`}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const focusable = event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }}
            className="relative flex max-h-[85svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 id={`product-description-title-${product.id}`} className="text-lg font-semibold">About {product.name}</h2>
              <button type="button" ref={descriptionClose} onClick={() => setDescriptionOpen(false)} aria-label="Close description" className="grid h-10 w-10 place-items-center rounded-full bg-mist text-ink hover:bg-line"><IconX /></button>
            </div>
            <div className="prose-lite min-h-0 overflow-y-auto px-6 py-5 text-sm" dangerouslySetInnerHTML={{ __html: product.description }} />
          </section>
        </div>
      )}

      <Reviews slug={product.slug} />
      <Related slug={product.slug} />
    </div>
  );
}

function Related({ slug }: { slug: string }) {
  const { currency } = useStore();
  const q = useQuery({ queryKey: ['related', slug, currency], queryFn: async () => (await api<{ data: Card[] }>(`products/${slug}/related`, { auth: 'none' })).data });
  if (!q.data?.length) return null;
  return <section className="mt-20"><h2 className="mb-6 text-2xl font-semibold tracking-tight">You may also like</h2><div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{q.data.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}</div></section>;
}

function Reviews({ slug }: { slug: string }) {
  const { signedIn } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['reviews', slug], queryFn: () => api<{ data: Review[]; meta: { total: number; avg: number } }>(`products/${slug}/reviews`, { auth: 'none' }) });
  const [rating, setRating] = useState(5); const [title, setTitle] = useState(''); const [body, setBody] = useState('');
  const m = useMutation({ mutationFn: () => api<{ message: string }>(`products/${slug}/reviews`, { method: 'POST', body: { rating, title: title || undefined, body: body || undefined } }), onSuccess: (r) => { toast(r.message); setTitle(''); setBody(''); qc.invalidateQueries({ queryKey: ['reviews', slug] }); }, onError: (e) => toast(errorMessage(e), 'error') });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  return (
    <section className="mt-20" aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="mb-6 text-2xl font-semibold tracking-tight">Reviews {q.data && q.data.meta.total > 0 && <span className="text-base font-normal text-ink/50">· {q.data.meta.avg.toFixed(1)} average ({q.data.meta.total})</span>}</h2>
      <div className="grid gap-10 md:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {q.data?.data.length === 0 && <p className="text-sm text-ink/60">No reviews yet.</p>}
          {q.data?.data.map((r) => (
            <article key={r.id} className="border-b border-line pb-6">
              <p className="flex gap-0.5 text-ink">{Array.from({ length: 5 }).map((_, i) => <IconStar key={i} filled={i < r.rating} width={16} height={16} />)}</p>
              {r.title && <p className="mt-2 font-medium">{r.title}</p>}{r.body && <p className="mt-1 text-sm text-ink/70">{r.body}</p>}
              <p className="mt-2 text-xs text-ink/45">{r.author} · {new Date(r.created_at).toLocaleDateString()}</p>
            </article>
          ))}
        </div>
        <div className="card h-fit p-5">
          {signedIn ? (
            <form onSubmit={submit} className="space-y-3">
              <p className="font-medium">Write a review</p>
              <div className="flex gap-1" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} stars`} aria-checked={rating === n} role="radio"><IconStar filled={n <= rating} width={24} height={24} /></button>)}</div>
              <input className="input" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
              <textarea className="input min-h-[90px]" placeholder="What did you think?" value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} />
              <button className="btn btn-primary w-full" disabled={m.isPending}>Submit review</button>
              <p className="text-xs text-ink/45">Only customers who bought this product can review it.</p>
            </form>
          ) : <p className="text-sm text-ink/70"><Link to="/login" className="underline">Sign in</Link> to review products you have bought.</p>}
        </div>
      </div>
    </section>
  );
}