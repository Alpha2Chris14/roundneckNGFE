import { Link } from 'react-router-dom';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { errorMessage } from '@/lib/api';
import type { ProductCard as Card } from '@/lib/types';
import { IconPlus } from './icons';
import { Price } from './Price';

export default function ProductCard({ product }: { product: Card }) {
  const { add } = useCart();
  const { toast } = useToast();
  const quick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    try { await add(product.default_variant_id as number, 1, product.id, product.image, event.currentTarget); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  return (
    <div className="group relative" data-cart-source>
      <Link to={`/p/${product.slug}`} className="block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-mist">
          {product.image ? <img src={product.image} alt={product.image_alt ?? product.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="grid h-full place-items-center text-sm text-ink/30">No image</div>}
          {product.on_sale && <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">Sale</span>}
          {!product.in_stock && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink">Sold out</span>}
        </div>
        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium">{product.name}</h3>
            <Price price={product.price_from} original={product.original_price_from} currency={product.currency} className="text-sm" />
            {product.has_variants && <span className="ml-1 text-xs text-ink/50">from</span>}
          </div>
        </div>
      </Link>
      {product.default_variant_id && product.in_stock && (
        <button onClick={quick} aria-label={`Add ${product.name} to cart`} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 opacity-0 shadow transition hover:bg-white group-hover:opacity-100 max-md:opacity-100"><IconPlus width={18} height={18} /></button>
      )}
    </div>
  );
}
