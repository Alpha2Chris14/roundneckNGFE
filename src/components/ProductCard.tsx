import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { errorMessage } from '@/lib/api';
import { rememberProduct } from '@/lib/productActivity';
import { useAuth } from '@/context/AuthContext';
import type { ProductCard as Card } from '@/lib/types';
import { IconPlus, IconX } from './icons';
import { Price } from './Price';

export default function ProductCard({ product }: { product: Card }) {
  const { add } = useCart();
  const { toast } = useToast();
  const customerId = useAuth()?.user?.id ?? null;
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const quickViewTrigger = useRef<HTMLButtonElement>(null);
  const quickViewClose = useRef<HTMLButtonElement>(null);
  const quick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    try { await add(product.default_variant_id as number, 1, product.id, product.image, event.currentTarget); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const hasHoverImage = Boolean(product.hover_image);

  useEffect(() => {
    if (!quickViewOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQuickViewOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    quickViewClose.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      quickViewTrigger.current?.focus();
    };
  }, [quickViewOpen]);

  return (
    <div className="group relative" data-cart-source>
      <div className="relative">
        <Link to={`/p/${product.slug}`} onClick={() => rememberProduct(product, customerId)} className="relative block aspect-[4/5] overflow-hidden bg-white">
          {product.image ? (
            <>
              <img
                src={product.image}
                alt={product.image_alt ?? product.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                className={`h-full w-full object-contain p-2 transition-opacity duration-300 ${hasHoverImage ? 'group-hover:opacity-0 group-focus-within:opacity-0' : ''}`}
              />
              {product.hover_image && (
                <img
                  src={product.hover_image}
                  alt={product.hover_image_alt ?? ''}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-contain p-2 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
                />
              )}
            </>
          ) : <div className="grid h-full place-items-center text-sm text-ink/30">No image</div>}
          {product.on_sale && <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">Sale</span>}
          {!product.in_stock && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink">Sold out</span>}
        </Link>
        <button
          type="button"
          ref={quickViewTrigger}
          onClick={() => setQuickViewOpen(true)}
          aria-label={`Quick view ${product.name}`}
          className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/70 px-5 py-3 text-sm font-medium text-white opacity-0 shadow-lg backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 max-md:opacity-100"
        >
          Quick view
        </button>
      </div>
      <Link to={`/p/${product.slug}`} onClick={() => rememberProduct(product, customerId)} className="mt-3 block text-center">
        <h3 className="truncate text-sm font-medium">{product.name}</h3>
        <div className="mt-1 flex items-center justify-center gap-1">
          <Price price={product.price_from} original={product.original_price_from} currency={product.currency} className="text-sm" />
          {product.has_variants && <span className="text-xs text-ink/50">from</span>}
        </div>
      </Link>
      {product.default_variant_id && product.in_stock && (
        <button onClick={quick} aria-label={`Add ${product.name} to cart`} className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full bg-white/90 opacity-0 shadow transition hover:bg-white group-hover:opacity-100 max-md:opacity-100"><IconPlus width={18} height={18} /></button>
      )}
      {quickViewOpen && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center bg-black/55 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuickViewOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`quick-view-title-${product.id}`}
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
            className="relative grid max-h-[90svh] w-full max-w-3xl grid-cols-1 overflow-y-auto rounded-2xl bg-paper shadow-2xl md:grid-cols-2"
          >
            <button
              type="button"
              ref={quickViewClose}
              onClick={() => setQuickViewOpen(false)}
              aria-label="Close quick view"
              className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-ink shadow hover:bg-white"
            >
              <IconX />
            </button>
            <div className="aspect-[4/5] overflow-hidden bg-white">
              {product.image
                ? <img src={product.image} alt={product.image_alt ?? product.name} referrerPolicy="no-referrer" className="h-full w-full object-contain p-3" />
                : <div className="grid h-full place-items-center text-sm text-ink/30">No image</div>}
            </div>
            <div className="flex flex-col justify-center p-6 pt-16 md:p-8">
              <h2 id={`quick-view-title-${product.id}`} className="text-2xl font-semibold tracking-tight">{product.name}</h2>
              <Price price={product.price_from} original={product.original_price_from} currency={product.currency} className="mt-3 text-lg" />
              {product.short_description && <p className="mt-4 text-sm leading-relaxed text-ink/70">{product.short_description}</p>}
              <Link
                to={`/p/${product.slug}`}
                onClick={() => {
                  rememberProduct(product, customerId);
                  setQuickViewOpen(false);
                }}
                className="btn btn-primary mt-6 w-full"
              >
                View product details
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
