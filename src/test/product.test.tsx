import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Product from '@/pages/Product';

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: apiMock };
});
vi.mock('@/context/CartContext', () => ({ useCart: () => ({ add: vi.fn() }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ signedIn: false, user: null }) }));
vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ currency: 'NGN', format: (amount: number | null | undefined) => `NGN ${amount}` }),
}));

const product = {
  id: 21,
  name: 'Joggers',
  slug: 'joggers',
  sku: null,
  short_description: 'Soft fabric for everyday wear.',
  description: '<p>Full description with care and fit details.</p>',
  brand: null,
  categories: [],
  tags: [],
  options: [],
  variants: [{
    id: 31,
    sku: 'JOGGERS-DEFAULT',
    title: 'Default',
    option_values: {},
    price: 1250000,
    original_price: 1250000,
    on_sale: false,
    currency: 'NGN',
    in_stock: true,
    low_stock: null,
    weight_grams: null,
    images: [],
  }],
  images: [
    { url: 'https://cdn.example.com/joggers-front.jpg', alt: 'Front view', variant_id: null },
    { url: 'https://cdn.example.com/joggers-back.jpg', alt: 'Back view', variant_id: null },
  ],
  requires_shipping: true,
  min_per_order: 1,
  max_per_order: null,
  rating: { avg: 0, count: 0 },
  seo: { title: 'Joggers', description: 'Everyday joggers', canonical_url: null, og_image: null, json_ld: {} },
};

function renderProduct() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/p/joggers']}>
        <Routes><Route path="/p/:slug" element={<Product />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('product detail gallery and description', () => {
  beforeEach(() => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === 'products/joggers') return { data: product };
      if (path === 'products/joggers/reviews') return { data: [], meta: { total: 0, avg: 0 } };
      if (path === 'products/joggers/related') return { data: [] };
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  it('keeps full-size imagery and thumbnails in a viewport-height gallery beside a scrollable details panel', async () => {
    renderProduct();

    expect(await screen.findByRole('img', { name: 'Front view' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Front view' }).className).toContain('object-contain');
    expect(screen.getByRole('button', { name: 'Image 2' })).toBeTruthy();

    const layout = screen.getByRole('button', { name: 'Image 2' }).closest('[data-cart-source]');
    expect(layout?.className).toContain('md:h-[calc(100svh_-_4rem)]');
    expect(layout?.children[1].className).toContain('md:overflow-y-auto');
  });

  it('shows the full description in a dismissible read-more dialog', async () => {
    renderProduct();

    fireEvent.click(await screen.findByRole('button', { name: 'Read more' }));

    expect(await screen.findByRole('dialog', { name: 'About Joggers' })).toBeTruthy();
    expect(screen.getByText('Full description with care and fit details.')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'About Joggers' })).toBeNull());
  });
});
