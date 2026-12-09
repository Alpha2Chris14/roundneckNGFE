import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconArrowLeft, IconArrowRight } from '@/components/icons';

export interface HeroSlide {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Optional background photo. Without one, a dark gradient is used. */
  image_url?: string | null;
  /** Portrait photo used on phones (screens narrower than 768px). Falls back to image_url. */
  mobile_image_url?: string | null;
  /** Which part of the photo stays in view when it is cropped, e.g. 'center top' (default) or 'center 20%'. */
  image_position?: string;
  /** Same as image_position, but for the phone photo. Default 'center'. */
  mobile_image_position?: string;
  primary: { label: string; to: string };
  secondary?: { label: string; to: string };
}

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    eyebrow: 'New season',
    title: 'Styled for every body.',
    subtitle: 'Meet the pieces, find your fit, and make the look your own.',
    image_url: '/hero/slide-1.png',
    mobile_image_url: '/hero/slide-1-mobile.png',
    primary: { label: 'Shop now', to: '/shop' },
    secondary: { label: 'Our story', to: '/#our-story' },
  },
  {
    eyebrow: 'The essentials',
    title: 'Track pants & sweat shorts.',
    subtitle: 'Comfortable everyday pieces in colours you will want to wear on repeat.',
    image_url: '/hero/slide-2.jpg',
    mobile_image_url: '/hero/slide-2-mobile.png',
    primary: { label: 'Shop the collection', to: '/shop' },
    secondary: { label: 'See the gallery', to: '/#gallery' },
  },
  {
    eyebrow: 'Roundneck in motion',
    title: 'The stories we wear.',
    subtitle: 'Watch the films and meet the people behind the pieces.',
    image_url: '/hero/slide-3.jpg',
    mobile_image_url: '/hero/slide-3-mobile.png',
    primary: { label: 'Watch films', to: '/#films' },
    secondary: { label: 'Get in touch', to: '/#contact' },
  },
];

const GRADIENTS = [
  'from-neutral-950 via-neutral-900 to-neutral-800',
  'from-stone-950 via-stone-900 to-stone-700',
  'from-zinc-950 via-zinc-900 to-zinc-700',
];

function SlideLink({ to, className, children }: { to: string; className: string; children: React.ReactNode }) {
  // hash links like "/#gallery" must scroll on the home page, so use a plain anchor
  if (to.startsWith('/#') || to.startsWith('#')) return <a href={to} className={className}>{children}</a>;
  return <Link to={to} className={className}>{children}</Link>;
}

export default function HeroSlider({ slides = DEFAULT_HERO_SLIDES, interval = 6000 }: { slides?: HeroSlide[]; interval?: number }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const go = useCallback((next: number) => setIndex((next + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), interval);
    return () => window.clearInterval(timer);
  }, [count, paused, interval]);

  if (!count) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured"
      className="relative h-[88svh] min-h-[520px] max-h-[900px] w-full overflow-hidden bg-neutral-950 text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') go(index - 1);
        if (event.key === 'ArrowRight') go(index + 1);
      }}
    >
      {slides.map((slide, i) => {
        const active = i === index;
        return (
          <div
            key={`${slide.title}-${i}`}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={!active}
            className={`absolute inset-0 transition-opacity duration-700 ${active ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}
          >
            {slide.image_url ? (
              <picture>
                {/* phones get the portrait photo, bigger screens get the landscape one */}
                {slide.mobile_image_url && <source media="(max-width: 767px)" srcSet={slide.mobile_image_url} />}
                <img
                  src={slide.image_url}
                  alt=""
                  loading={i === 0 ? 'eager' : 'lazy'}
                  style={{ '--pos-m': slide.mobile_image_position ?? 'center', '--pos-d': slide.image_position ?? 'center top' } as React.CSSProperties}
                  className="absolute inset-0 h-full w-full object-cover [object-position:var(--pos-m)] md:[object-position:var(--pos-d)]"
                />
              </picture>
            ) : <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[i % GRADIENTS.length]}`} />}
            <div className="absolute inset-0 bg-black/45" />

            <div className="container-x relative flex h-full flex-col items-center justify-center pb-16 text-center">
              {slide.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/70">{slide.eyebrow}</p>}
              {(() => { const Heading = i === 0 ? 'h1' : 'h2'; return <Heading className="mt-4 max-w-4xl font-serif text-5xl font-normal leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">{slide.title}</Heading>; })()}
              {slide.subtitle && <p className="mt-5 max-w-xl text-base text-white/80 sm:text-lg">{slide.subtitle}</p>}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <SlideLink to={slide.primary.to} className="inline-flex h-12 items-center justify-center bg-white px-8 text-sm font-semibold uppercase tracking-widest text-black transition hover:bg-white/90">{slide.primary.label}</SlideLink>
                {slide.secondary && <SlideLink to={slide.secondary.to} className="inline-flex h-12 items-center justify-center border border-white/60 px-8 text-sm font-semibold uppercase tracking-widest text-white transition hover:bg-white hover:text-black">{slide.secondary.label}</SlideLink>}
              </div>
            </div>
          </div>
        );
      })}

      {count > 1 && <>
        <button type="button" onClick={() => go(index - 1)} aria-label="Previous slide" className="absolute left-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/30 bg-black/30 text-white backdrop-blur transition hover:bg-white hover:text-black md:grid"><IconArrowLeft /></button>
        <button type="button" onClick={() => go(index + 1)} aria-label="Next slide" className="absolute right-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/30 bg-black/30 text-white backdrop-blur transition hover:bg-white hover:text-black md:grid"><IconArrowRight /></button>
        <div className="absolute inset-x-0 bottom-6 z-20 flex items-center justify-center gap-2">
          {slides.map((slide, i) => (
            <button
              key={`${slide.title}-dot-${i}`}
              type="button"
              onClick={() => go(i)}
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === index}
              className={`h-2 rounded-full transition-all ${i === index ? 'w-10 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'}`}
            />
          ))}
        </div>
      </>}
    </section>
  );
}