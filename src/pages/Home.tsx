import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ProductCard from '@/components/ProductCard';
import HeroSlider, { type HeroSlide } from '@/components/HeroSlider';
import Runway from '@/components/runway/Runway';
import { ErrorBox, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Look, PostCard, ProductCard as Card, RunwaySettings } from '@/lib/types';
import { getSocialVideoEmbedUrl } from '@/lib/socialVideo';

const DEFAULT_RUNWAY: RunwaySettings = { title: 'Styled for every body.', subtitle: 'Meet the pieces, find your fit, and make the look your own.', desktop_style: 'cinema', mobile_style: 'ring', panel_radius: 20 };
const DEFAULT_CEO_BIO = 'Roundneckng is built on a simple belief: getting dressed should feel like being yourself. This is where we share the people and purpose behind the pieces.';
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
  const { currency, store } = useStore();
  const looks = useQuery({ queryKey: ['looks', currency], queryFn: () => api<{ data: Look[]; settings: RunwaySettings }>('looks', { auth: 'none' }) });
  const featured = useQuery({ queryKey: ['featured', currency], queryFn: async () => (await api<{ data: Card[] }>('products/featured', { auth: 'none' })).data });
  const posts = useQuery({ queryKey: ['posts-home'], queryFn: async () => (await api<{ data: PostCard[] }>('blog', { auth: 'none' })).data.slice(0, 3) });
  const homepageVideos = store?.settings.homepage_videos ?? [];
  const videoEmbeds = homepageVideos.map((url) => ({ url, embedUrl: getSocialVideoEmbedUrl(url) }));
  const socialLinks = Object.entries(store?.settings.social_links ?? {}).filter(([, url]) => /^https?:\/\//i.test(url));
  const contactHref = store?.settings.support_email
    ? `mailto:${store.settings.support_email}`
    : store?.settings.support_phone
      ? `tel:${store.settings.support_phone.replace(/[^\d+]/g, '')}`
      : socialLinks[0]?.[1];
  const showcase = looks.data?.data.length ? looks.data.data : LOCAL_LOOKS;
  // optional: slides can be set from store settings later; otherwise the built-in slides are used
  const heroSlides = (store?.settings as { hero_slides?: HeroSlide[] } | undefined)?.hero_slides;

  return (
    <>
      <HeroSlider slides={heroSlides?.length ? heroSlides : undefined} />
      <Runway looks={showcase} settings={{ ...DEFAULT_RUNWAY, ...looks.data?.settings }} />

      <section className="container-x mt-16">
        <div className="mb-6 flex items-end justify-between"><h2 className="font-serif text-3xl font-normal tracking-tight sm:text-4xl">Featured</h2><Link to="/shop" className="text-sm underline underline-offset-4">Shop all</Link></div>
        {featured.isError && <ErrorBox error={featured.error} retry={() => featured.refetch()} />}
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {featured.isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)}
          {featured.data?.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        {featured.data?.length === 0 && <p className="text-sm text-ink/60">Nothing featured yet. <Link className="underline" to="/shop">Browse all products</Link>.</p>}
      </section>

      {!!posts.data?.length && (
        <section className="container-x mt-20">
          <div className="mb-6 flex items-end justify-between"><h2 className="font-serif text-3xl font-normal tracking-tight sm:text-4xl">From the journal</h2><Link to="/blog" className="text-sm underline underline-offset-4">All stories</Link></div>
          <div className="grid gap-6 md:grid-cols-3">
            {posts.data.map((p) => (
              <Link key={p.id} to={`/blog/${p.slug}`} className="group">
                <div className="aspect-[16/10] overflow-hidden rounded-[1.5rem] bg-mist">{p.cover_url && <img src={p.cover_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />}</div>
                <h3 className="mt-4 font-serif text-xl">{p.title}</h3>
                {p.excerpt && <p className="mt-1 line-clamp-2 text-sm text-ink/60">{p.excerpt}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section id="gallery" className="container-x mt-24 scroll-mt-24">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/55">A closer look</p>
            <h2 className="mt-3 font-serif text-4xl font-normal tracking-tight sm:text-5xl">Made to be worn your way.</h2>
          </div>
          <Link to="/shop" className="text-sm font-medium underline underline-offset-4">Explore the collection</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {showcase.slice(2, 7).map((look, index) => (
            <Link key={look.id} to={look.pieces[0] ? `/p/${look.pieces[0].slug}` : '/#shop-the-look'} aria-label={`Shop ${look.title}`} className="group">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-mist">
                <img src={look.image_url} alt={look.title} loading="lazy" className="h-full w-full object-contain p-1 transition duration-700 group-hover:scale-[1.04]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-70 transition group-hover:opacity-90" />
                <div className="absolute inset-x-4 bottom-4 text-white">
                  <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/75">{String(index + 1).padStart(2, '0')} / The edit</p>
                  <p className="mt-1 text-sm font-medium capitalize">{look.title}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="films" className="mt-24 scroll-mt-24 bg-mist py-16 sm:py-20">
        <div className="container-x">
          <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/55">Roundneck in motion</p>
              <h2 className="mt-3 font-serif text-4xl font-normal tracking-tight sm:text-5xl">The stories we wear.</h2>
            </div>
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {socialLinks.map(([platform, url]) => (
                  <a key={platform} href={url} target="_blank" rel="noreferrer" className="text-sm font-medium capitalize underline underline-offset-4">
                    Follow on {platform}
                  </a>
                ))}
              </div>
            )}
          </div>
          {videoEmbeds.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videoEmbeds.map(({ url, embedUrl }, index) => (
                <div key={`${url}-${index}`} className="overflow-hidden rounded-[1.5rem] border border-line bg-paper">
                  {embedUrl ? (
                    <iframe
                      title={`Roundneckng social video ${index + 1}`}
                      src={embedUrl}
                      className={`w-full ${embedUrl.includes('instagram.com') || embedUrl.includes('tiktok.com') ? 'aspect-[9/16] max-h-[560px]' : 'aspect-video'}`}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  ) : (
                    <p role="alert" className="p-6 text-sm text-ink/70">This video link is not supported. Add a public Instagram Reel, TikTok, or YouTube video URL in Store settings.</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-[1.5rem] border border-line bg-paper px-6 py-10 text-center">
              <div className="max-w-md">
                <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-line text-xl">▶</span>
                <h3 className="mt-5 font-serif text-2xl">Your next story starts here.</h3>
                <p className="mt-2 text-sm leading-6 text-ink/65">Add public Instagram Reel, TikTok, or YouTube video links in Store settings to play them right here.</p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="our-story" className="scroll-mt-24 bg-ink text-paper">
        <div className="container-x grid gap-10 py-16 sm:py-20 md:grid-cols-2 md:items-center md:gap-16">
          <div className="relative grid aspect-[4/5] max-h-[620px] place-items-center overflow-hidden rounded-[1.5rem] bg-mist text-ink">
            {store?.settings.ceo_image_url ? (
              <img src={store.settings.ceo_image_url} alt={store.settings.ceo_name || 'Roundneckng CEO'} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="flex flex-col items-center gap-5 text-center">
                <img src="/brand-mark.png" alt="" className="h-16 w-14 object-contain" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/60">Portrait coming soon</span>
              </div>
            )}
            <span className="absolute left-5 top-5 text-[10px] font-semibold uppercase tracking-[0.22em] text-ink/65">The people behind the pieces</span>
          </div>
          <div className="max-w-xl py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-paper/60">Our point of view</p>
            <h2 className="mt-4 font-serif text-5xl font-normal leading-[1.05] tracking-tight sm:text-6xl">Meet the CEO.</h2>
            <p className="mt-5 text-lg text-paper/80">{store?.settings.ceo_name || 'The person behind Roundneckng'}</p>
            <p className="mt-5 max-w-lg text-sm leading-7 text-paper/70">{store?.settings.ceo_bio || DEFAULT_CEO_BIO}</p>
            <a href="#contact" className="mt-8 inline-flex items-center gap-3 border-b border-paper/50 pb-2 text-sm font-medium hover:border-paper">
              Get to know us <span aria-hidden>→</span>
            </a>
          </div>
        </div>
      </section>

      <section id="contact" className="container-x scroll-mt-24 py-16 sm:py-24">
        <div className="grid gap-8 rounded-[1.75rem] border border-line bg-paper p-7 sm:p-10 md:grid-cols-[1fr_auto] md:items-end md:p-14">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/55">Personal service, always</p>
            <h2 className="mt-3 font-serif text-4xl font-normal tracking-tight sm:text-5xl">We’d love to hear from you.</h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-ink/65">A question about your order, a fit check, or just saying hello? Our team is here for it.</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {store?.settings.support_email && <a className="underline underline-offset-4" href={`mailto:${store.settings.support_email}`}>{store.settings.support_email}</a>}
              {store?.settings.support_phone && <a className="underline underline-offset-4" href={`tel:${store.settings.support_phone.replace(/[^\d+]/g, '')}`}>{store.settings.support_phone}</a>}
              {socialLinks.map(([platform, url]) => <a key={platform} href={url} target="_blank" rel="noreferrer" className="capitalize underline underline-offset-4">{platform}</a>)}
            </div>
            {!store?.settings.support_email && !store?.settings.support_phone && socialLinks.length === 0 && (
              <p className="mt-6 text-sm text-ink/55">Contact details will appear here once they’re added in Store settings.</p>
            )}
          </div>
          {contactHref && (
            <a href={contactHref} className="btn btn-primary px-7 py-3.5">
              Get in touch <span aria-hidden>→</span>
            </a>
          )}
        </div>
      </section>
    </>
  );
}