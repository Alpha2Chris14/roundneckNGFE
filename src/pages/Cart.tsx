import { Link } from 'react-router-dom';
import { CartLines, CouponBox, TotalsBox } from '@/components/CartDrawer';
import { Empty, PageLoader } from '@/components/ui';
import { useCart } from '@/context/CartContext';

export default function CartPage() {
  const { cart, loading } = useCart();
  if (loading) return <PageLoader />;
  if (!cart || !cart.items.length) return <div className="container-x"><Empty title="Your cart is empty"><Link to="/shop" className="btn btn-primary mt-2">Start shopping</Link></Empty></div>;
  return (
    <div className="container-x py-10">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">Your cart</h1>
      <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          {cart.warnings.map((w, i) => <p key={i} className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{w.message}</p>)}
          <CartLines />
        </div>
        <aside className="card h-fit space-y-4 p-5">
          <CouponBox />
          <TotalsBox />
          <p className="text-xs text-ink/50">Shipping and taxes are calculated at checkout.</p>
          <Link to="/checkout" className="btn btn-primary w-full">Checkout</Link>
        </aside>
      </div>
    </div>
  );
}
