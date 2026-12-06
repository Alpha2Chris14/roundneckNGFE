import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { IconBag, IconSearch, IconStar } from '@/components/icons';
import { Empty, ErrorBox, Skeleton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { api } from '@/lib/api';
import { clearRecentProducts, getFavoriteProducts, getRecentProducts, rememberProduct, toggleFavoriteProduct } from '@/lib/productActivity';
import type { Category, ProductCard as Card } from '@/lib/types';
import { Price } from '@/components/Price';

interface ProductListResponse { data: Card[] }
interface CategoryResponse { data: Category[] }

function flattenCategories(categories: Category[]): Category[] {
  return categories.flatMap((category) => [category, ...flattenCategories(category.children ?? [])]);
}

function ProductTile({ product, favorite, customerId, onFavorite }: { product: Card; favorite: boolean; customerId: number | null; onFavorite: () => void }) {
  return (
    <article className="flex min-w-0 gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm transition hover:border-violet-200 hover:shadow-md">
      <Link to={`/p/${product.slug}`} onClick={() => rememberProduct(product, customerId)} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-28 sm:w-28">
        {product.image
          ? <img src={product.image} alt={product.image_alt ?? product.name} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          : <span className="grid h-full place-items-center text-xs text-slate-400">No photo</span>}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link to={`/p/${product.slug}`} onClick={() => rememberProduct(product, customerId)} className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-violet-800">{product.name}</Link>
            <p className="mt-1 text-xs text-slate-500">{product.in_stock ? 'Ready to shop' : 'Currently unavailable'}</p>
          </div>
          <button
            type="button"
            aria-label={favorite ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`}
            aria-pressed={favorite}
            onClick={onFavorite}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${favorite ? 'bg-violet-100 text-violet-800' : 'bg-slate-50 text-slate-500 hover:bg-violet-50 hover:text-violet-800'}`}
          >
            <IconStar filled={favorite} width={16} height={16} />
          </button>
        </div>
        <div className="flex items-end justify-between gap-2">
          <Price price={product.price_from} original={product.original_price_from} currency={product.currency} className="text-sm" />
          <Link to={`/p/${product.slug}`} onClick={() => rememberProduct(product, customerId)} className="text-xs font-semibold text-violet-800 hover:underline">View item</Link>
        </div>
      </div>
    </article>
  );
}

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const { currency } = useStore();
  const { user } = useAuth();
  const customerId = user?.id ?? null;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('featured');
  const [availability, setAvailability] = useState('');
  const [recent, setRecent] = useState(() => getRecentProducts(customerId));
  const [favorites, setFavorites] = useState(() => getFavoriteProducts(customerId));
  const featured = useQuery({
    queryKey: ['customer-dashboard-products', currency],
    queryFn: async () => (await api<ProductListResponse>('products/featured', { auth: 'none' })).data,
  });
  const categoryQuery = useQuery({
    queryKey: ['customer-dashboard-categories'],
    queryFn: async () => (await api<CategoryResponse>('categories', { auth: 'none' })).data,
  });
  const categories = flattenCategories(categoryQuery.data ?? []);
  const favoriteIds = new Set(favorites.map((product) => product.id));
  const recommended = featured.data?.filter((product) => !favoriteIds.has(product.id)) ?? [];
  const searchProducts = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('category', category);
    if (sort !== 'featured') params.set('sort', sort);
    if (availability) params.set('in_stock', '1');
    navigate(`/shop${params.size ? `?${params.toString()}` : ''}`);
  };

  const toggleFavorite = (product: Card) => {
    setFavorites(toggleFavoriteProduct(product, customerId));
  };

  const syncRecent = () => setRecent(getRecentProducts(customerId));

  return (
    <div className="mx-auto max-w-6xl">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[.15em] text-violet-800">Your shopping space</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Find your next favorite</h1>
                  <p className="mt-1 text-sm text-slate-500">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}. Pick up where you left off.</p>
                </div>
                <Link to="/account/orders" className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-900 sm:inline-flex">
                  <IconBag width={16} height={16} /> View orders
                </Link>
              </div>

              <form onSubmit={searchProducts} className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm sm:grid-cols-[minmax(180px,1fr)_repeat(3,minmax(110px,150px))_auto] sm:items-end sm:p-4">
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Search for a product</span>
                  <span className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100">
                    <IconSearch width={16} height={16} />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-slate-400 focus:ring-0" placeholder="💬 Try “soft cotton tee”" />
                  </span>
                </label>
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Category</span>
                  <select value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
                    <option value="">All categories</option>
                    {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Sort by</span>
                  <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
                    <option value="featured">Featured</option><option value="newest">Newest</option><option value="best_selling">Popular</option>
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Availability</span>
                  <select value={availability} onChange={(event) => setAvailability(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
                    <option value="">Any stock</option><option value="in_stock">In stock</option>
                  </select>
                </label>
                <button className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-900 px-4 text-sm font-semibold text-white transition hover:bg-violet-800 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2">
                  Go search <IconSearch width={15} height={15} />
                </button>
              </form>

              <section className="mt-7" aria-labelledby="recent-heading">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div><h2 id="recent-heading" className="text-lg font-bold text-slate-900">Recently viewed</h2><p className="text-xs text-slate-500">Easy to find again, just like that.</p></div>
                  {recent.length > 0 && <button type="button" onClick={() => { clearRecentProducts(customerId); syncRecent(); }} className="text-xs font-semibold text-slate-500 hover:text-violet-800">Clear history</button>}
                </div>
                {recent.length > 0
                  ? <div className="grid gap-3 md:grid-cols-2">{recent.slice(0, 4).map((product) => <ProductTile key={product.id} product={product} favorite={favoriteIds.has(product.id)} customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</div>
                  : <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-sm text-slate-500">Products you open will show up here so you can find them again quickly.</div>}
              </section>

              <section id="favorites" className="mt-8 scroll-mt-24" aria-labelledby="favorites-heading">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div><h2 id="favorites-heading" className="text-lg font-bold text-slate-900">Favorite products</h2><p className="text-xs text-slate-500">Keep the pieces you love close by.</p></div>
                  <Link to="/shop" className="text-xs font-semibold text-violet-800 hover:underline">Browse all</Link>
                </div>
                {favorites.length > 0
                  ? <div className="grid gap-3 md:grid-cols-2">{favorites.slice(0, 4).map((product) => <ProductTile key={product.id} product={product} favorite customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</div>
                  : featured.isError
                    ? <ErrorBox error={featured.error} retry={() => featured.refetch()} />
                    : featured.isLoading
                      ? <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 2 }).map((_, index) => <Skeleton key={index} className="h-32 rounded-2xl" />)}</div>
                      : recommended.length > 0
                        ? <div className="grid gap-3 md:grid-cols-2">{recommended.slice(0, 4).map((product) => <ProductTile key={product.id} product={product} favorite={false} customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</div>
                        : <Empty title="No favorites yet">Tap the star on a product to save it here. <Link to="/shop" className="ml-1 font-semibold text-violet-800 underline">Explore the shop</Link>.</Empty>}
              </section>

              {categoryQuery.isError && <p className="mt-4 text-xs text-amber-800">Categories could not be loaded. You can still search all products.</p>}
    </div>
  );
}
