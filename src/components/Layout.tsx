import { useEffect, useState, type CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { track } from '@/lib/analytics';
import { useCart } from '@/context/CartContext';
import CartDrawer from './CartDrawer';
import ChatWidget from './ChatWidget';
import ConsentBanner from './ConsentBanner';
import Footer from './Footer';
import Header from './Header';

export default function Layout() {
  const { pathname } = useLocation();
  const { flight } = useCart();
  const [visibleFlight, setVisibleFlight] = useState(flight);
  useEffect(() => { window.scrollTo(0, 0); track('page_view'); }, [pathname]);
  useEffect(() => {
    if (!flight) return;
    setVisibleFlight(flight);
    const timer = window.setTimeout(() => setVisibleFlight(null), 900);
    return () => window.clearTimeout(timer);
  }, [flight]);
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      {visibleFlight && (
        <div
          key={visibleFlight.id}
          aria-hidden="true"
          className="cart-flight grid place-items-center overflow-hidden rounded-xl border-2 border-white bg-white text-lg font-bold text-ink"
          style={{ left: visibleFlight.x, top: visibleFlight.y, width: 52, height: 68, '--flight-x': `${visibleFlight.dx}px`, '--flight-y': `${visibleFlight.dy}px` } as CSSProperties}
        >
          {visibleFlight.image ? <img src={visibleFlight.image} alt="" className="h-full w-full rounded-lg object-cover" /> : 'R'}
        </div>
      )}
      <main className="flex-1"><Outlet /></main>
      <Footer />
      <CartDrawer />
      <ChatWidget />
      <ConsentBanner />
    </div>
  );
}
