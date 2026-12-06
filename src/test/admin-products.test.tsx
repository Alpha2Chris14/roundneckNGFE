import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminProducts from '@/admin/AdminProducts';
import { storage } from '@/lib/storage';

vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({
    currency: 'NGN',
    store: { base_currency: 'NGN', currencies: [{ code: 'NGN', name: 'Nigerian Naira', decimals: 2, symbol: '₦', rate: '1' }] },
    format: (amount: number) => `NGN ${amount.toLocaleString()}`,
  }),
}));

vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('admin products', () => {
  beforeEach(() => {
    storage.adminToken = 'staff-products-token';
  });

  it('creates clear option combinations and sends photos as secure image links', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.includes('/admin/products/generate-variants')) {
        return response({ data: [{ sku: 'TEE-SMALL', option_values: { Size: 'Small' } }], count: 1 });
      }
      if (url.endsWith('/admin/products') && init?.method === 'POST') {
        return response({ data: { id: 21, name: 'Soft cotton tee', status: 'draft', currency: 'NGN', base_price: 1250000, sale_price: null, is_featured: false, requires_shipping: true } }, 201);
      }
      if (url.endsWith('/admin/products/21/images')) {
        return response({ data: [{ id: 90, url: 'https://cdn.example.com/tee.jpg' }] }, 201);
      }
      return response({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/products']}>
          <Routes><Route path="/admin/products" element={<AdminProducts />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add a product' }));
    fireEvent.change(screen.getByLabelText('Product name'), { target: { value: 'Soft cotton tee' } });
    fireEvent.change(screen.getByLabelText(/Price \(NGN\)/), { target: { value: '12500.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add an option' }));
    fireEvent.change(screen.getByLabelText(/Stock code prefix/), { target: { value: 'TEE' } });
    fireEvent.change(screen.getByLabelText('Option 1 name'), { target: { value: 'Size' } });
    fireEvent.change(screen.getByLabelText(/Choices/), { target: { value: 'Small' } });
    fireEvent.click(screen.getByRole('button', { name: 'Build variations' }));
    fireEvent.change(await screen.findByLabelText(/Or paste photo links/), { target: { value: 'https://cdn.example.com/tee.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add product' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/admin/products/21/images'),
      expect.objectContaining({ method: 'POST' }),
    ));
    const productCall = calls.find((call) => call.url.endsWith('/admin/products') && call.init?.method === 'POST');
    expect(productCall).toBeTruthy();
    const productBody = JSON.parse(String(productCall?.init?.body)) as {
      base_price: number;
      options: { name: string; values: string[] }[];
      variants: { option_values: Record<string, string>; sku: string }[];
    };
    expect(productBody.base_price).toBe(1250000);
    expect(productBody.options).toEqual([{ name: 'Size', values: ['Small'] }]);
    expect(productBody.variants[0]).toMatchObject({ sku: 'TEE-SMALL', option_values: { Size: 'Small' } });
    const imageCall = calls.find((call) => call.url.endsWith('/admin/products/21/images'));
    expect(imageCall?.init?.body).toBeInstanceOf(FormData);
    expect((imageCall?.init?.body as FormData).getAll('image_urls[]')).toEqual(['https://cdn.example.com/tee.jpg']);
  });

  it('removes a product photo from the product editor', async () => {
    let imageExists = true;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/admin/products/21/images/90') && init?.method === 'DELETE') {
        imageExists = false;
        return response({ message: 'Image removed.' });
      }
      if (url.endsWith('/admin/products/21')) {
        return response({ data: {
          id: 21,
          name: 'Soft cotton tee',
          sku: 'TEE',
          status: 'active',
          currency: 'NGN',
          base_price: 1250000,
          sale_price: null,
          short_description: null,
          description: null,
          is_featured: false,
          requires_shipping: true,
          options: [],
          variants: [{ id: 31, sku: 'TEE', title: 'Default', option_values: {}, price: null, sale_price: null, on_hand: 5, is_active: true }],
          images: imageExists ? [{ id: 90, url: 'https://cdn.example.com/tee.jpg', alt: null }] : [],
        } });
      }
      if (url.split('?')[0].endsWith('/admin/products')) {
        return response({ data: [{ id: 21, name: 'Soft cotton tee', sku: 'TEE', status: 'active', currency: 'NGN', base_price: 1250000, sale_price: null, is_featured: false, requires_shipping: true }], meta: { total: 1, current_page: 1, last_page: 1 } });
      }
      return response({ data: [] });
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/products']}>
          <Routes><Route path="/admin/products" element={<AdminProducts />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove product photo 1' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/admin/products/21/images/90'),
      expect.objectContaining({ method: 'DELETE' }),
    ));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove product photo 1' })).toBeNull());
  });
});
