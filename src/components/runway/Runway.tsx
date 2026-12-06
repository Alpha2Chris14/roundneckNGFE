import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { errorMessage } from '@/lib/api';
import { useMediaQuery } from '@/lib/hooks';
import type { Look, LookPiece, ProductCard, RunwaySettings } from '@/lib/types';
import { IconArrowLeft, IconArrowRight, IconInstagram, IconPlus } from '../icons';

type Style = RunwaySettings['desktop_style'] | RunwaySettings['mobile_style'];
const DISPLAY_STYLES: { value: Style; label: string }[] = [
  { value: 'ring', label: 'Gallery Arc' },
  { value: 'cinema', label: 'Catwalk Cinema' },
  { value: 'queue', label: 'Editorial Trio' },
];

/** Where a look stands, relative to the active one (offset 0 = front and centre). */
export function place(offset: number, style: Style, total = 27): { x: number; scale: number; opacity: number; rotate: number; z: number } {
  const a = Math.abs(offset);
  const s = Math.sign(offset);
  const z = 100 - a;
  switch (style) {
    case 'queue':   // three equally sized portraits with generous spacing
      return { x: offset * 35, scale: 1, opacity: a <= 1 ? 1 : 0, rotate: 0, z: z - a * 5 };
    case 'morph':   // phone: the front model plus a peek of the next
      if (offset === 0) return { x: 0, scale: 1, opacity: 1, rotate: 0, z };
      if (offset === 1) return { x: 54, scale: 0.74, opacity: 0.75, rotate: 0, z };
      return { x: s * 90, scale: 0.6, opacity: 0, rotate: 0, z };
    case 'ring': {
      const depth = a * 36;
      const scale = (1500 + depth) / 1500;
      const opacity = a <= 1 ? 1 : a === 2 ? 0.24 : 0;
      return { x: offset * 32, scale, opacity, rotate: -offset * 13, z: 1000 - a };
    }
    case 'cinema':  // desktop: big hero model, a receding line-up on both sides
    default:
      if (offset === 0) return { x: 0, scale: 1, opacity: 1, rotate: 0, z };
      return { x: s * (30 + (a - 1) * 13), scale: Math.max(0.4, 0.66 - (a - 1) * 0.09), opacity: a > 3 ? 0 : Math.max(0.3, 0.8 - (a - 1) * 0.2), rotate: 0, z };
  }
}

export default function Runway({ looks, settings }: { looks: Look[]; settings: RunwaySettings }) {
  const desktop = useMediaQuery('(min-width: 768px)');
  const [selectedStyle, setSelectedStyle] = useState<Style | null>(null);
  const configuredStyle = desktop ? settings.desktop_style : settings.mobile_style;
  const style: Style = selectedStyle ?? (configuredStyle === 'morph' ? 'cinema' : configuredStyle);
  const [active, setActive] = useState(0);
  const [pinId, setPinId] = useState<number | null>(null);
  const touch = useRef<{ x: number; moved: boolean } | null>(null);
  const lastSwipe = useRef(false);
  const n = looks.length;
  const activeIndex = n ? ((active % n) + n) % n : 0;
  const look = looks[activeIndex];

  const go = useCallback((i: number) => { if (n) setActive(((i % n) + n) % n); setPinId(null); }, [n]);
  const next = useCallback(() => go(activeIndex + 1), [go, activeIndex]);
  const prev = useCallback(() => go(activeIndex - 1), [go, activeIndex]);

  // warm the images next to the active look so swipes feel instant
  useEffect(() => {
    [activeIndex - 1, activeIndex + 1, activeIndex + 2].forEach((i) => {
      const l = looks.length ? looks[((i % looks.length) + looks.length) % looks.length] : undefined;
      if (l) { const im = new Image(); im.src = l.image_url; }
    });
  }, [activeIndex, looks]);

  const onPointerDown = (e: React.PointerEvent) => { touch.current = { x: e.clientX, moved: false }; };
  const onPointerUp = (e: React.PointerEvent) => {
    const t = touch.current; touch.current = null;
    if (!t) return;
    const dx = e.clientX - t.x;
    if (Math.abs(dx) > 50) { t.moved = true; dx < 0 ? next() : prev(); }
    lastSwipe.current = t.moved;
  };

  const selectPin = (productId: number, id: number) => {
    setPinId(id);
    document.getElementById(`piece-${productId}`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };
  const selectedProduct = look?.pins.find((p) => p.id === pinId)?.product_id ?? null;

  if (!n || !look) return null;
  const radius = settings.panel_radius;

  return (
    <section id="shop-the-look" aria-roledescription="carousel" aria-label={settings.title} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); }}
      className="relative overflow-hidden bg-paper outline-none" style={{ '--panel-radius': `${radius}px` } as CSSProperties}>
      <div className="container-x pt-8 md:pt-14">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/55">The Roundneck edit</p>
        <h1 className="font-serif text-5xl font-normal leading-[1.05] tracking-tight sm:text-6xl md:text-8xl">{settings.title}</h1>
        {settings.subtitle && <p className="mt-3 max-w-md text-sm leading-6 text-ink/60 sm:text-base">{settings.subtitle}</p>}
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Runway display style">
          {DISPLAY_STYLES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => setSelectedStyle(value)}
              aria-pressed={style === value}
              className={`rounded-full border px-3.5 py-2 text-xs font-medium transition sm:text-sm ${style === value ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink/70 hover:border-ink hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="container-x grid gap-0 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        {/* ----- stage ----- */}
        <div>
          <div className={`relative h-[58svh] min-h-[340px] select-none md:h-[68svh] ${style === 'ring' ? 'overflow-hidden' : ''}`} style={{ perspective: style === 'ring' ? '1500px' : undefined, perspectiveOrigin: '50% 46%', touchAction: 'pan-y' }}
            onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { touch.current = null; }}>
            <div className={`absolute inset-0 ${style === 'ring' ? 'runway-stage-3d' : ''}`}>
              {looks.map((l, i) => {
                const o = ((i - activeIndex + n / 2) % n + n) % n - n / 2;
                const p = place(o, style, n);
                const isActive = o === 0;
                return (
                  <div key={l.id} className="absolute bottom-0 h-full w-0 motion-reduce:transition-none" style={{ left: `${50 + p.x}%`, zIndex: p.z, transition: 'left 700ms cubic-bezier(.2,.8,.2,1)' }}>
                    <div className={`absolute bottom-0 left-0 h-full motion-reduce:transition-none ${style === 'ring' ? 'runway-ring-card' : ''}`} aria-hidden={p.opacity === 0} role="group" tabIndex={!isActive && p.opacity > 0 ? 0 : -1} aria-label={`${i + 1} of ${n}: ${l.title}`}
                      style={{ transform: style === 'ring' ? `translateX(-50%) translateZ(${-Math.abs(o) * 36}px) rotateY(${p.rotate}deg) scale(${p.scale})` : `translateX(-50%) scale(${p.scale}) rotateY(${p.rotate}deg)`, transformOrigin: '50% 100%', opacity: p.opacity, transition: 'transform 700ms cubic-bezier(.2,.8,.2,1), opacity 700ms ease, filter 700ms ease', pointerEvents: p.opacity < 0.45 ? 'none' : 'auto', filter: style === 'ring' && Math.abs(o) > 1 ? `blur(${(Math.abs(o) - 1) * 1.5}px)` : 'none' }}
                      onClick={() => { if (!isActive && !lastSwipe.current) go(i); }}
                      onKeyDown={(e) => { if (!isActive && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(i); } }}>
                      <div className="relative h-full">
                        <img src={l.image_url} alt={l.title} draggable={false} loading={Math.abs(o) <= 1 ? 'eager' : 'lazy'} className="h-full w-auto max-w-none select-none object-contain" />
                        <span className="pointer-events-none absolute -bottom-1 left-1/2 h-4 w-[72%] -translate-x-1/2 rounded-[50%] bg-black/25 blur-md" aria-hidden />
                        {isActive && l.pins.map((pin) => (
                          <div key={pin.id} className={`absolute z-20 flex items-center gap-1.5 ${pin.x > 58 ? 'flex-row-reverse' : ''}`} style={{ left: `${pin.x}%`, top: `${pin.y}%`, transform: pin.x > 58 ? 'translate(-18px,-50%)' : 'translate(-14px,-50%)' }}>
                            <button onClick={(e) => { e.stopPropagation(); selectPin(pin.product_id, pin.id); }} aria-label={`Pin ${pin.number}: ${pin.label}`}
                              className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold shadow-md transition ${pinId === pin.id ? 'scale-110 bg-ink text-white' : 'bg-white text-ink'}`}>
                              <span className="absolute inset-0 animate-ping rounded-full bg-white/70 motion-reduce:hidden" aria-hidden />
                              <span className="relative">{pin.number}</span>
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); selectPin(pin.product_id, pin.id); }}
                              className="whitespace-nowrap rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium shadow-md backdrop-blur max-sm:max-w-[90px] max-sm:truncate">{pin.label}</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {look.instagram_handle && (
              <a href={`https://instagram.com/${look.instagram_handle}`} target="_blank" rel="noreferrer" onPointerDown={(e) => e.stopPropagation()}
                className="absolute bottom-2 left-0 z-[200] flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink backdrop-blur hover:bg-white">
                <IconInstagram width={14} height={14} />@{look.instagram_handle}
              </a>
            )}
          </div>

          {/* ----- progress ----- */}
          <div className="mt-4 flex items-center gap-3 md:gap-5">
            <button onClick={prev} aria-label="Previous look" className="grid h-10 w-10 place-items-center rounded-full border border-line transition hover:border-ink"><IconArrowLeft /></button>
            <div className="flex-1">
              <div className="flex gap-1.5">
                {looks.map((l, i) => (
                  <button key={l.id} onClick={() => go(i)} aria-label={`Show ${l.title}`} className="group h-5 flex-1">
                    <span className={`block h-[3px] rounded-full transition-all ${i === activeIndex ? 'bg-ink' : i < activeIndex ? 'bg-ink/40' : 'bg-ink/15 group-hover:bg-ink/30'}`} />
                  </button>
                ))}
              </div>
              <p className="mt-1 flex justify-between text-[11px] font-medium uppercase tracking-wide text-ink/60">
                <span><span className="mr-2 text-ink">{String(activeIndex + 1).padStart(2, '0')}</span>{look.title}</span>
                <span>{activeIndex + 1}/{n}</span>
              </p>
            </div>
            <button onClick={next} aria-label="Next look" className="grid h-10 w-10 place-items-center rounded-full border border-line transition hover:border-ink"><IconArrowRight /></button>
          </div>
        </div>

        {/* ----- "In this look" panel (side on desktop, rounded sheet on phones) ----- */}
        <LookPanel look={look} selected={selectedProduct} desktop={desktop} />
      </div>
      <div className="h-6 md:h-12" />
    </section>
  );
}

function LookPanel({ look, selected, desktop }: { look: Look; selected: number | null; desktop: boolean }) {
  const { addMany } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const addFullLook = async (sourceElement: HTMLButtonElement) => {
    const missingVariant = look.pieces.find((piece) => !piece.variant_id && !piece.default_variant_id);
    if (missingVariant) {
      toast(`Choose options for ${missingVariant.name} before adding this look.`, 'error');
      navigate(`/p/${missingVariant.slug}`);
      return;
    }

    const soldOut = look.pieces.find((piece) => !piece.in_stock);
    if (soldOut) {
      toast(`${soldOut.name} is currently sold out.`, 'error');
      return;
    }

    setBusy(true);
    try {
      await addMany(look.pieces.map((piece) => ({
        variantId: piece.variant_id ?? piece.default_variant_id!,
        productId: piece.id,
        imageUrl: piece.image,
      })), sourceElement);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="mt-5 rounded-t-[var(--panel-radius)] bg-mist p-4 lg:mt-6 lg:self-start lg:rounded-[var(--panel-radius)] lg:p-5" aria-label="In this look">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">{desktop ? 'In this look' : look.title}</h2>
        {look.pieces.length > 0 && <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">{look.pieces.length} {look.pieces.length === 1 ? 'piece' : 'pieces'}</span>}
      </div>
      {desktop && <p className="-mt-2 mb-3 text-xs text-ink/55">{look.title}</p>}
      <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible">
        {look.pieces.map((piece) => <Piece key={piece.id} piece={piece} highlighted={selected === piece.id} />)}
        {look.pieces.length === 0 && (
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="text-sm font-medium">Make this look your own.</p>
            <p className="mt-1 text-xs text-ink/55">Find everyday essentials in the shop.</p>
            <Link to="/shop" className="btn btn-primary mt-3 w-full">Shop the collection</Link>
          </div>
        )}
      </div>
      {look.pieces.length > 0 && (
        <div className="mt-4 border-t border-ink/10 pt-4">
          <button type="button" disabled={busy} onClick={(event) => void addFullLook(event.currentTarget)} className="btn btn-primary w-full disabled:opacity-60">
            {busy ? 'Adding look…' : `Add ${look.pieces.length === 1 ? 'look' : 'all pieces'} to cart`}
          </button>
          <p className="mt-2 text-center text-[11px] leading-5 text-ink/55">Add every item styled on this model in one step.</p>
        </div>
      )}
    </aside>
  );
}

function Piece({ piece, highlighted }: { piece: LookPiece; highlighted: boolean }) {
  const { add } = useCart();
  const { format } = useStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const pin = piece.variant_id ?? piece.default_variant_id;
  const onAdd = async (sourceElement: HTMLButtonElement) => {
    if (!pin) { navigate(`/p/${piece.slug}`); return; }
    setBusy(true);
    try { await add(pin, 1, piece.id, piece.image, sourceElement); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <div id={`piece-${piece.id}`} data-cart-source className={`flex min-w-[250px] snap-center items-center gap-3 rounded-2xl bg-white p-2.5 transition lg:min-w-0 ${highlighted ? 'ring-2 ring-ink' : 'ring-1 ring-line'}`}>
      <Link to={`/p/${piece.slug}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-mist">
        {piece.image && <img src={piece.image} alt={piece.image_alt ?? piece.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" loading="lazy" />}
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/p/${piece.slug}`} className="block truncate text-sm font-medium hover:underline">{piece.name}</Link>
        {piece.variant_title && <p className="truncate text-[11px] text-ink/50">{piece.variant_title}</p>}
        <p className="text-sm">
          {format(piece.price_from, piece.currency)}
          {piece.original_price_from != null && piece.price_from != null && piece.original_price_from > piece.price_from && <span className="ml-1.5 text-xs text-ink/40 line-through">{format(piece.original_price_from, piece.currency)}</span>}
        </p>
        {!piece.in_stock && <p className="text-xs text-ink/50">Sold out</p>}
      </div>
      <button onClick={(event) => onAdd(event.currentTarget)} disabled={busy || !piece.in_stock} aria-label={pin ? `Add ${piece.name} to cart` : `Choose options for ${piece.name}`}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/15 transition hover:bg-ink hover:text-white disabled:opacity-40">
        {pin ? <IconPlus width={18} height={18} /> : <IconArrowRight width={18} height={18} />}
      </button>
    </div>
  );
}
