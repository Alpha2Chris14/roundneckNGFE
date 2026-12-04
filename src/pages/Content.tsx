import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ProductCard from '@/components/ProductCard';
import { Empty, ErrorBox, PageLoader } from '@/components/ui';
import { useStore } from '@/context/StoreContext';
import { api } from '@/lib/api';
import type { Paged, PostCard, ProductCard as Card } from '@/lib/types';
import { useEffect } from 'react';

export function Blog() {
  const q = useQuery({ queryKey: ['blog'], queryFn: () => api<{ data: PostCard[]; meta: Paged }>('blog', { auth: 'none' }) });
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <div className="container-x py-12"><ErrorBox error={q.error} /></div>;
  return (
    <div className="container-x py-10"><h1 className="mb-8 text-3xl font-semibold tracking-tight">Journal</h1>
      {!q.data?.data.length && <Empty title="No stories yet" />}
      <div className="grid gap-8 md:grid-cols-3">{q.data?.data.map((p) => (
        <Link key={p.id} to={`/blog/${p.slug}`} className="group"><div className="aspect-[16/10] overflow-hidden rounded-2xl bg-mist">{p.cover_url && <img src={p.cover_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}</div>
          {p.category && <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink/50">{p.category}</p>}<h2 className="mt-1 text-lg font-medium">{p.title}</h2>{p.excerpt && <p className="mt-1 line-clamp-2 text-sm text-ink/60">{p.excerpt}</p>}</Link>))}</div></div>
  );
}

interface PostFull extends PostCard { body: string }
export function BlogPost() {
  const { slug = '' } = useParams();
  const q = useQuery({ queryKey: ['post', slug], retry: false, queryFn: () => api<{ data: PostFull; related_products: Card[]; seo: { title: string; description: string | null } }>(`blog/${slug}`, { auth: 'none' }) });
  useEffect(() => { if (q.data) document.title = q.data.seo.title; }, [q.data]);
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <div className="container-x py-12"><ErrorBox error={q.error} /></div>;
  const p = q.data!.data;
  return (
    <article className="container-x max-w-3xl py-10">
      {p.category && <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{p.category}</p>}
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{p.title}</h1><p className="mt-2 text-sm text-ink/50">{new Date(p.published_at).toLocaleDateString()}</p>
      {p.cover_url && <img src={p.cover_url} alt="" className="mt-6 w-full rounded-2xl" />}
      <div className="prose-lite mt-8" dangerouslySetInnerHTML={{ __html: p.body }} />
      {q.data!.related_products.length > 0 && <div className="mt-14"><h2 className="mb-4 text-xl font-semibold">Shop this story</h2><div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{q.data!.related_products.map((r) => <ProductCard key={r.id} product={r} />)}</div></div>}
    </article>
  );
}

export function StaticPage() {
  const { slug = '' } = useParams();
  const q = useQuery({ queryKey: ['page', slug], retry: false, queryFn: () => api<{ data: { title: string; body: string } }>(`pages/${slug}`, { auth: 'none' }) });
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <NotFound />;
  return <div className="container-x max-w-3xl py-10"><h1 className="text-4xl font-semibold tracking-tight">{q.data!.data.title}</h1><div className="prose-lite mt-6" dangerouslySetInnerHTML={{ __html: q.data!.data.body }} /></div>;
}

export function Collection() {
  const { slug = '' } = useParams();
  const { currency } = useStore();
  const q = useQuery({ queryKey: ['collection', slug, currency], retry: false, queryFn: () => api<{ data: Card[] }>(`collections/${slug}/products`, { auth: 'none' }) });
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <NotFound />;
  return <div className="container-x py-10"><h1 className="mb-8 text-3xl font-semibold capitalize tracking-tight">{slug.replace(/-/g, ' ')}</h1><div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{q.data!.data.map((p) => <ProductCard key={p.id} product={p} />)}</div></div>;
}

export function NotFound() {
  return <div className="container-x py-24 text-center"><p className="text-6xl font-semibold">404</p><p className="mt-3 text-ink/60">We couldn’t find that page.</p><Link to="/" className="btn btn-primary mt-6">Back to home</Link></div>;
}
