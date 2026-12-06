import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';

export default function Footer() {
  const { store } = useStore();
  const s = store?.settings;
  const brandName = store?.name && store.name !== 'My Store' ? store.name : 'Roundneckng';
  const socialLinks = Object.entries(s?.social_links ?? {}).filter(([, value]) => /^https?:\/\//i.test(value));
  return (
    <footer className="mt-24 bg-ink text-paper">
      <div className="container-x grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(3,1fr)] lg:gap-16 lg:py-20">
        <div className="max-w-sm">
          <Link to="/" className="inline-flex items-center gap-3">
            <img src={s?.logo_url ?? '/brand-mark.png'} alt="" className="h-10 w-9 object-contain" />
            <span className="font-serif text-2xl">{brandName}</span>
          </Link>
          <p className="mt-5 text-sm leading-6 text-paper/65">{s?.store_description || 'Everyday essentials, thoughtfully made for everybody.'}</p>
          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            {socialLinks.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer" className="capitalize text-paper/70 transition hover:text-paper">{name}</a>)}
          </div>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-paper/45">Shop</p>
          <ul className="mt-5 space-y-3 text-sm text-paper/75"><li><Link className="transition hover:text-paper" to="/shop">All products</Link></li><li><Link className="transition hover:text-paper" to="/shop?on_sale=1">Sale</Link></li><li><a className="transition hover:text-paper" href="/#shop-the-look">Shop the look</a></li><li><a className="transition hover:text-paper" href="/#gallery">The gallery</a></li><li><Link className="transition hover:text-paper" to="/blog">Journal</Link></li></ul>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-paper/45">Help</p>
          <ul className="mt-5 space-y-3 text-sm text-paper/75"><li><Link className="transition hover:text-paper" to="/track">Track your order</Link></li><li><Link className="transition hover:text-paper" to="/account">My account</Link></li><li><Link className="transition hover:text-paper" to="/pages/shipping-policy">Shipping</Link></li><li><Link className="transition hover:text-paper" to="/pages/returns">Returns</Link></li></ul>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-paper/45">Get in touch</p>
          <ul className="mt-5 space-y-3 text-sm text-paper/75">
            {s?.support_email && <li><a className="transition hover:text-paper" href={`mailto:${s.support_email}`}>{s.support_email}</a></li>}
            {s?.support_phone && <li><a className="transition hover:text-paper" href={`tel:${s.support_phone.replace(/[^\d+]/g, '')}`}>{s.support_phone}</a></li>}
            <li><a className="transition hover:text-paper" href="/#contact">Contact our team <span aria-hidden>→</span></a></li>
          </ul>
        </div>
      </div>
      <div className="container-x flex flex-col gap-2 border-t border-white/15 py-5 text-xs text-paper/45 sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
        <p>Everyday, for everybody.</p>
      </div>
    </footer>
  );
}
