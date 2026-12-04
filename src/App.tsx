import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Home from './pages/Home';
import Shop from './pages/Shop';
import Product from './pages/Product';
import CartPage from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderPage from './pages/Order';
import Track from './pages/Track';
import { EmailVerified, Forgot, Login, Register, Reset } from './pages/Auth';
import { AccountAddresses, AccountLayout, AccountOrders, AccountProfile, RequireAuth } from './pages/Account';
import { Blog, BlogPost, Collection, NotFound, StaticPage } from './pages/Content';

const AdminShell = lazy(() => import('./admin/AdminShell').then((m) => ({ default: m.AdminShell })));
const AdminLogin = lazy(() => import('./admin/AdminShell').then((m) => ({ default: m.AdminLogin })));
const LooksEditor = lazy(() => import('./admin/LooksEditor'));

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="p/:slug" element={<Product />} />
          <Route path="collections/:slug" element={<Collection />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders/:number" element={<OrderPage />} />
          <Route path="track" element={<Track />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<Forgot />} />
          <Route path="reset-password" element={<Reset />} />
          <Route path="email-verified" element={<EmailVerified />} />
          <Route path="account" element={<RequireAuth><AccountLayout /></RequireAuth>}>
            <Route index element={<AccountOrders />} />
            <Route path="addresses" element={<AccountAddresses />} />
            <Route path="profile" element={<AccountProfile />} />
          </Route>
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:slug" element={<BlogPost />} />
          <Route path="pages/:slug" element={<StaticPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin/login" element={<AdminLogin />} />
        <Route path="admin" element={<AdminShell />}>
          <Route index element={<LooksEditor />} />
          <Route path="looks" element={<LooksEditor />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
