import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductCard from '@/components/ProductCard';
import type { ProductCard as Card } from '@/lib/types';

vi.mock('@/context/CartContext', () => ({ useCart: () => ({ add: vi.fn() }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 9 } }) }));
vi.mock('@/context/StoreContext', () => ({ useStore: () => ({ format: (amount: number) => `NGN ${amount}` }) }));

const product: Card = {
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
  is_featured: false,
  rating: { avg: 0, count: 0 },
};

describe('product card activity', () => {
  beforeEach(() => localStorage.clear());

  it('shows the full product image and an optional alternate image on hover', () => {
    render(
      <MemoryRouter>
        <ProductCard product={{ ...product, hover_image: 'https://cdn.example.com/tee-model.jpg', hover_image_alt: 'Model wearing soft cotton tee' }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('img', { name: 'Soft cotton tee' }).className).toContain('object-contain');
    expect(screen.getByRole('img', { name: 'Model wearing soft cotton tee' }).className).toContain('group-hover:opacity-100');
    expect(screen.getByRole('heading', { name: 'Soft cotton tee' }).parentElement?.className).toContain('text-center');
  });

  it('opens and closes a quick-view dialog from the product card', () => {
    render(<MemoryRouter><ProductCard product={product} /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Quick view Soft cotton tee' }));

    expect(screen.getByRole('dialog', { name: 'Soft cotton tee' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View product details' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close quick view' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('records viewed products separately for the signed-in customer', () => {
    render(<MemoryRouter><ProductCard product={product} /></MemoryRouter>);

    fireEvent.click(screen.getAllByRole('link', { name: /soft cotton tee/i })[0]);

    expect(JSON.parse(localStorage.getItem('roundneck.recent-products:9') ?? '[]')).toMatchObject([{ id: 21, slug: 'soft-cotton-tee' }]);
    expect(localStorage.getItem('roundneck.recent-products:guest')).toBeNull();
  });
});
