import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';

export default function Footer() {
  const { store } = useStore();
  const s = store?.settings;
  const brandName = store?.name && store.name !== 'My Store' ? store.name : 'Roundneckng';
  return (
    <footer className="mt-20 border-t border-line bg-mist">
      <div className="container-x grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold">{brandName}</p>
          {s?.store_description && <p className="mt-2 max-w-xs text-sm text-ink/60">{s.store_description}</p>}
        </div>
        <div>
          <p className="label">Shop</p>
          <ul className="space-y-2 text-sm"><li><Link to="/shop">All products</Link></li><li><Link to="/shop?on_sale=1">Sale</Link></li><li><Link to="/blog">Journal</Link></li></ul>
        </div>
        <div>
          <p className="label">Help</p>
          <ul className="space-y-2 text-sm"><li><Link to="/track">Track your order</Link></li><li><Link to="/account">My account</Link></li><li><Link to="/pages/shipping-policy">Shipping</Link></li><li><Link to="/pages/returns">Returns</Link></li></ul>
        </div>
        <div>
          <p className="label">Contact</p>
          <ul className="space-y-2 text-sm text-ink/70">
            {s?.support_email && <li><a href={`mailto:${s.support_email}`}>{s.support_email}</a></li>}
            {s?.support_phone && <li>{s.support_phone}</li>}
            {Object.entries(s?.social_links ?? {}).map(([k, v]) => <li key={k}><a href={v} target="_blank" rel="noreferrer" className="capitalize">{k}</a></li>)}
          </ul>
        </div>
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-ink/50">© {new Date().getFullYear()} {brandName}. All rights reserved.</div>
    </footer>
  );
}
