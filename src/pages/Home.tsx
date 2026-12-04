import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ProductCard from '@/components/ProductCard';
import Runway from '@/components/runway/Runway';
import { ErrorBox, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Look, PostCard, ProductCard as Card, RunwaySettings } from '@/lib/types';

const DEFAULT_RUNWAY: RunwaySettings = { title: 'Styled for every body.', subtitle: 'Meet the pieces, find your fit, and make the look your own.', desktop_style: 'cinema', mobile_style: 'ring', panel_radius: 20 };
const MODEL_TITLES = [
  'Plum track pants', 'Olive track pants', 'Cocoa track pants', 'Espresso track pants',
  'Pink sweat shorts', 'Sky-blue sweat shorts', 'Rose wide-leg pants', 'Black track pants',
  'Plum sweat shorts', 'Sky-blue sweat shorts', 'Pink sweat shorts', 'Black sweat shorts',
  'Plum track pants', 'Olive track pants', 'Mocha track pants', 'Rose track pants',
  'Cocoa track pants', 'Black track pants', 'Grey track pants', 'Sky-blue track pants',
  'Navy track pants', 'Cocoa sweat shorts', 'Black sweat shorts', 'Grey wide-leg pants',
  'Rose track pants', 'Sky-blue track pants',
];
const LOCAL_LOOKS: Look[] = MODEL_TITLES.map((title, index) => ({
  id: -(index + 1),
  title,
  slug: `roundneck-look-${index + 1}`,
  image_url: `/models/pose-${String(index + 1).padStart(2, '0')}.png`,
  instagram_handle: null,
  pins: [],
  pieces: [],
}));

export default function Home() {
  const { currency } = useStore();
  const looks = useQuery({ queryKey: ['looks', currency], queryFn: () => api<{ data: Look[]; settings: RunwaySettings }>('looks', { auth: 'none' }) });
  const featured = useQuery({ queryKey: ['featured', currency], queryFn: async () => (await api<{ data: Card[] }>('products/featured', { auth: 'none' })).data });
  const posts = useQuery({ queryKey: ['posts-home'], queryFn: async () => (await api<{ data: PostCard[] }>('blog', { auth: 'none' })).data.slice(0, 3) });
  const showcase = useMemo(() => {
    if (looks.data?.data.length) return looks.data.data;
    return LOCAL_LOOKS.map((localLook, index) => {
      const piece = featured.data?.[index % (featured.data.length || 1)];
      if (!piece) return localLook;
      return {
        ...localLook,
        pins: [{ id: localLook.id, number: 1, x: 52, y: 58, label: piece.name, product_id: piece.id, product_slug: piece.slug, variant_id: piece.default_variant_id }],
        pieces: [piece],
      };
    });
  }, [featured.data, looks.data]);

  return (
    <>
      <Runway looks={showcase} settings={{ ...DEFAULT_RUNWAY, ...looks.data?.settings }} />

      <section className="container-x mt-16">
        <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl font-semibold tracking-tight">Featured</h2><Link to="/shop" className="text-sm underline">Shop all</Link></div>
        {featured.isError && <ErrorBox error={featured.error} retry={() => featured.refetch()} />}
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {featured.isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)}
          {featured.data?.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        {featured.data?.length === 0 && <p className="text-sm text-ink/60">Nothing featured yet. <Link className="underline" to="/shop">Browse all products</Link>.</p>}
      </section>

      {!!posts.data?.length && (
        <section className="container-x mt-20">
          <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl font-semibold tracking-tight">From the journal</h2><Link to="/blog" className="text-sm underline">All stories</Link></div>
          <div className="grid gap-6 md:grid-cols-3">
            {posts.data.map((p) => (
              <Link key={p.id} to={`/blog/${p.slug}`} className="group">
                <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-mist">{p.cover_url && <img src={p.cover_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}</div>
                <h3 className="mt-3 font-medium">{p.title}</h3>
                {p.excerpt && <p className="mt-1 line-clamp-2 text-sm text-ink/60">{p.excerpt}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
