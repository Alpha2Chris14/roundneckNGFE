import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Shop from '@/pages/Shop';

const queryResult = vi.hoisted(() => ({
  data: {
    data: [],
    meta: { total: 0, per_page: 24, current_page: 1, last_page: 1 },
    facets: {
      options: {},
      categories: [{ id: 1, name: 'Tops', slug: 'tops', count: 0 }],
      price_range: { currency: 'NGN', min: null, max: null },
    },
  },
  isError: false,
  isLoading: false,
  isFetching: false,
  refetch: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  keepPreviousData: vi.fn(),
  useQuery: () => queryResult,
}));
vi.mock('@/components/ProductCard', () => ({ default: () => null }));
vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ currency: 'NGN', store: { currencies: [] }, format: (amount: number) => `NGN ${amount}` }),
}));
vi.mock('@/lib/api', () => ({ api: vi.fn() }));

function renderShop() {
  return render(<MemoryRouter><Shop /></MemoryRouter>);
}

describe('shop filters and navigation', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('keeps the filter sidebar sticky and lets shoppers collapse it', () => {
    renderShop();
    const sidebar = screen.getByRole('complementary');

    expect(sidebar.className).toContain('sticky');
    expect(sidebar.className).toContain('overflow-y-auto');
    expect(sidebar.getAttribute('aria-hidden')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Hide filters' }));

    expect(screen.getByRole('button', { name: 'Show filters' })).toBeTruthy();
    expect(sidebar.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a back-to-top button after scrolling and returns to the page top', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 600 });
    renderShop();

    fireEvent.click(screen.getByRole('button', { name: 'Back to top' }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });
});
