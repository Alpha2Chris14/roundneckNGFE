import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomerDashboard from '@/pages/CustomerDashboard';
import type { ProductCard } from '@/lib/types';

vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ currency: 'NGN', format: (amount: number) => `NGN ${amount.toLocaleString()}` }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 9, name: 'Taylor Customer', email: 'taylor@example.com' } }),
}));

const product: ProductCard = {
  id: 21,
  name: 'Soft cotton tee',
  slug: 'soft-cotton-tee',
  short_description: null,
  image: 'https://cdn.example.com/tee.jpg',
  image_alt: 'Soft cotton tee',
  currency: 'NGN',
  price_from: 1250000,
  original_price_from: null,
  on_sale: false,
  has_variants: false,
  default_variant_id: 31,
  in_stock: true,
  is_featured: true,
  rating: { avg: 0, count: 0 },
};

function LocationSearch() {
  return <p>{useLocation().search}</p>;
}

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route path="/account" element={<CustomerDashboard />} />
          <Route path="/shop" element={<LocationSearch />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('customer shopping dashboard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/products/featured')) {
        return new Response(JSON.stringify({ data: [product] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.endsWith('/categories')) {
        return new Response(JSON.stringify({ data: [{ id: 4, name: 'Clothing', slug: 'clothing', children: [] }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
  });

  it('lets customers save featured products to their favorites', async () => {
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: 'Save Soft cotton tee to favorites' }));

    expect(await screen.findByRole('button', { name: 'Remove Soft cotton tee from favorites' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('roundneck.favorite-products:9') ?? '[]')).toMatchObject([{ id: 21, slug: 'soft-cotton-tee' }]);
  });

  it('sends search choices to the shop using customer-friendly filters', async () => {
    renderDashboard();

    fireEvent.change(await screen.findByLabelText('Search for a product'), { target: { value: 'cotton tee' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'clothing' } });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'newest' } });
    fireEvent.change(screen.getByLabelText('Availability'), { target: { value: 'in_stock' } });
    fireEvent.click(screen.getByRole('button', { name: /go search/i }));

    expect(await screen.findByText('?q=cotton+tee&category=clothing&sort=newest&in_stock=1')).toBeTruthy();
  });
});
