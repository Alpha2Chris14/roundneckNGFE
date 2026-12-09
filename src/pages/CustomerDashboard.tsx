import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { IconBag, IconSearch, IconStar, IconUser } from '@/components/icons';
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

const selectClass = 'h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none transition focus:border-ink';

/* One card style used everywhere */
function Panel({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return <section {...rest} className={`rounded-2xl border border-line bg-white p-5 sm:p-6 ${className}`}>{children}</section>;
}

function PanelHeader({ title, id, action }: { title: string; id: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
      {action}
    </div>
  );
}

function ProductTile({ product, favorite, customerId, onFavorite }: { product: Card; favorite: boolean; customerId: number | null; onFavorite: () => void }) {
  const remember = () => rememberProduct(product, customerId);
  return (
    <article className="group min-w-0">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-mist">
        <Link to={`/p/${product.slug}`} onClick={remember} className="absolute inset-0 block" aria-label={product.name}>
          {product.image
            ? <img src={product.image} alt={product.image_alt ?? product.name} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-3 transition duration-300 group-hover:scale-[1.03]" />
            : <span className="grid h-full place-items-center text-xs text-ink/40">No photo</span>}
        </Link>
        <button
          type="button"
          aria-label={favorite ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`}
          aria-pressed={favorite}
          onClick={onFavorite}
          className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full shadow-sm transition ${favorite ? 'bg-ink text-white' : 'bg-white/90 text-ink hover:bg-white'}`}
        >
          <IconStar filled={favorite} width={15} height={15} />
        </button>
        {!product.in_stock && <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-ink/70">Sold out</span>}
      </div>
      <Link to={`/p/${product.slug}`} onClick={remember} className="mt-3 line-clamp-1 block text-sm font-medium text-ink hover:underline">{product.name}</Link>
      <Price price={product.price_from} original={product.original_price_from} currency={product.currency} className="mt-0.5 text-sm text-ink/70" />
    </article>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{children}</div>;
}

function Shortcut({ to, title, hint, icon }: { to: string; title: string; hint: string; icon: ReactNode }) {
  return (
    <Link to={to} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-ink">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mist text-ink transition group-hover:bg-ink group-hover:text-white">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block truncate text-xs text-ink/55">{hint}</span>
      </span>
    </Link>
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
  const [inStock, setInStock] = useState(false);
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
  const firstName = user?.name ? user.name.split(' ')[0] : '';

  const searchProducts = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('category', category);
    if (sort !== 'featured') params.set('sort', sort);
    if (inStock) params.set('in_stock', '1');
    navigate(`/shop${params.size ? `?${params.toString()}` : ''}`);
  };

  const toggleFavorite = (product: Card) => setFavorites(toggleFavoriteProduct(product, customerId));
  const syncRecent = () => setRecent(getRecentProducts(customerId));

  return (
    <div className="space-y-5">
      {/* WELCOME + SEARCH */}
      <Panel aria-labelledby="welcome-heading">
        <h1 id="welcome-heading" className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</h1>
        <p className="mt-1 text-sm text-ink/60">Search the shop or pick up where you left off.</p>
        <form onSubmit={searchProducts} className="mt-5 flex flex-wrap items-center gap-2">
          <label className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line px-3 transition focus-within:border-ink">
            <IconSearch width={16} height={16} />
            <span className="sr-only">Search for a product</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-ink/40 focus:ring-0" placeholder="Search products" />
          </label>
          <select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)} className={selectClass}>
            <option value="">All categories</option>
            {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </select>
          <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value)} className={selectClass}>
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="best_selling">Most popular</option>
          </select>
          <button type="button" aria-pressed={inStock} onClick={() => setInStock((v) => !v)} className={`h-11 rounded-xl border px-4 text-sm font-medium transition ${inStock ? 'border-ink bg-ink text-white' : 'border-line text-ink hover:border-ink'}`}>In stock</button>
          <button type="submit" className="btn btn-primary h-11 px-6">Search</button>
        </form>
      </Panel>

      {/* SHORTCUT CARDS */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Shortcut to="/account/orders" title="Orders" hint="Track your purchases" icon={<IconBag width={18} height={18} />} />
        <Shortcut to="/account#favorites" title="Favorites" hint={favorites.length ? `${favorites.length} saved` : 'Nothing saved yet'} icon={<IconStar width={18} height={18} />} />
        <Shortcut to="/account/addresses" title="Addresses" hint="Where we deliver" icon={<span aria-hidden="true">⌖</span>} />
        <Shortcut to="/account/profile" title="Profile" hint="Details and password" icon={<IconUser width={18} height={18} />} />
      </div>

      {/* RECENTLY VIEWED */}
      <Panel aria-labelledby="recent-heading">
        <PanelHeader
          id="recent-heading"
          title="Recently viewed"
          action={recent.length > 0 ? <button type="button" onClick={() => { clearRecentProducts(customerId); syncRecent(); }} className="text-sm text-ink/55 hover:text-ink">Clear</button> : undefined}
        />
        {recent.length > 0
          ? <Grid>{recent.slice(0, 4).map((product) => <ProductTile key={product.id} product={product} favorite={favoriteIds.has(product.id)} customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</Grid>
          : <p className="py-6 text-center text-sm text-ink/55">Products you open will show up here. <Link to="/shop" className="ml-1 font-medium text-ink underline underline-offset-4">Browse the shop</Link></p>}
      </Panel>

      {/* FAVORITES (falls back to featured picks) */}
      <Panel id="favorites" className="scroll-mt-24" aria-labelledby="favorites-heading">
        <PanelHeader
          id="favorites-heading"
          title={favorites.length > 0 ? 'Your favorites' : 'Picked for you'}
          action={<Link to="/shop" className="text-sm text-ink/55 hover:text-ink">Browse all</Link>}
        />
        {favorites.length > 0
          ? <Grid>{favorites.slice(0, 8).map((product) => <ProductTile key={product.id} product={product} favorite customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</Grid>
          : featured.isError
            ? <ErrorBox error={featured.error} retry={() => featured.refetch()} />
            : featured.isLoading
              ? <Grid>{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="aspect-[4/5] rounded-xl" />)}</Grid>
              : recommended.length > 0
                ? <Grid>{recommended.slice(0, 4).map((product) => <ProductTile key={product.id} product={product} favorite={false} customerId={customerId} onFavorite={() => toggleFavorite(product)} />)}</Grid>
                : <Empty title="No favorites yet">Tap the star on a product to save it here. <Link to="/shop" className="ml-1 font-medium underline">Explore the shop</Link>.</Empty>}
      </Panel>

      {categoryQuery.isError && <p className="text-xs text-amber-800">Categories could not be loaded. You can still search all products.</p>}
    </div>
  );
}