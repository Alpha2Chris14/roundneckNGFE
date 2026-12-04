import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import Checkout from '@/pages/Checkout';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { StoreProvider } from '@/context/StoreContext';
import { ToastProvider } from '@/context/ToastContext';
import { storage } from '@/lib/storage';

const cart = { data: { token: 'c_1', currency: 'NGN', discount_code: null, code_error: null, applied_discounts: [], free_shipping: false, warnings: [], needs_shipping: true,
  items: [{ variant_id: 11, product_id: 3, name: 'Classic Cotton Tee', slug: 'classic-cotton-tee', variant_title: 'M / Black', sku: 'TEE-M-BLACK', image_url: null, unit_price: 700000, original_price: 850000, on_sale: true, quantity: 2, line_total: 1400000, line_discount: 0 }],
  totals: { subtotal: 1400000, discount_total: 0, shipping_total: 0, tax_total: 0, total: 1400000, tax_inclusive: false } } };
const store = { data: { name: 'Shop', base_currency: 'NGN', currencies: [{ code: 'NGN', name: 'Naira', symbol: '₦', decimals: 2, rate: '1' }], prices_include_tax: false, settings: {} } };
const rates = { data: [{ id: 'zone:1', label: 'Standard delivery', carrier: null, price: 150000, currency: 'NGN', eta_min_days: 2, eta_max_days: 5, provider: 'zone' }] };
const methods = { data: [{ code: 'bank_transfer', name: 'Bank transfer', instructions: null }, { code: 'paystack', name: 'Card (Paystack)', instructions: null }] };
const placed = { data: { order: { number: 'SO-261130-K3F9A' }, payment: { type: 'bank_transfer', reference: 'R', amount: 1550000, currency: 'NGN', bank_name: 'GTBank', account_name: 'Shop', account_number: '0123456789', instructions: null, message: '', payment_id: 31 }, order_token: 'tok_secret' } };

function run(checkoutResponse: { status: number; body: unknown }) {
  const calls: { url: string; method: string; body?: Record<string, unknown> }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input); const method = init?.method ?? 'GET';
    calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined });
    let status = 200; let body: unknown = {};
    if (url.endsWith('/store')) body = store;
    else if (url.endsWith('/cart')) body = cart;
    else if (url.includes('shipping-rates')) body = rates;
    else if (url.includes('payment-methods')) body = methods;
    else if (url.endsWith('/checkout') && method === 'POST') { status = checkoutResponse.status; body = checkoutResponse.body; }
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/checkout']}>
        <ToastProvider><StoreProvider><AuthProvider><CartProvider>
          <Routes><Route path="/checkout" element={<Checkout />} /><Route path="/orders/:number" element={<p>ORDER PAGE</p>} /></Routes>
        </CartProvider></AuthProvider></StoreProvider></ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return calls;
}

async function fillGuestForm() {
  await screen.findByLabelText('Email');
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type('Email', 'ada@example.com'); type('First name', 'Ada'); type('Last name', 'Obi'); type('Address', '12 Marina Road'); type('City', 'Lagos'); type('Phone', '+2348012345678');
}

describe('Checkout page', () => {
  it('places a guest bank-transfer order with exactly the right payload and keeps the guest order token', async () => {
    const calls = run({ status: 201, body: placed });
    await fillGuestForm();
    await screen.findByText('Standard delivery', {}, { timeout: 4000 });            // shipping options loaded for the address
    await waitFor(() => expect((screen.getByRole('button', { name: /get bank details/i }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /get bank details/i }));
    await screen.findByText('ORDER PAGE');

    const post = calls.find((c) => c.url.endsWith('/checkout') && c.method === 'POST')!;
    expect(post.body).toMatchObject({ email: 'ada@example.com', shipping_rate_id: 'zone:1', payment_method: 'bank_transfer', shipping_address: { first_name: 'Ada', line1: '12 Marina Road', city: 'Lagos', country: 'NG' } });
    // the client never sends money values
    const sent = JSON.stringify(post.body);
    for (const forbidden of ['"total"', '"subtotal"', 'unit_price', '"price"', '"amount"']) expect(sent).not.toContain(forbidden);
    expect(storage.orderToken('SO-261130-K3F9A')).toBe('tok_secret');
    expect(storage.cartToken).toBeNull();                                           // converted cart is forgotten
  });

  it('shows a business error from the server and stays on the page', async () => {
    run({ status: 422, body: { message: 'Only 1 left in stock for M / Black.', code: 'insufficient_stock' } });
    await fillGuestForm();
    await screen.findByText('Standard delivery', {}, { timeout: 4000 });
    await waitFor(() => expect((screen.getByRole('button', { name: /get bank details/i }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /get bank details/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Only 1 left');
    expect(screen.queryByText('ORDER PAGE')).toBeNull();
  });

  it('disables ordering until the address is complete', async () => {
    run({ status: 201, body: placed });
    await screen.findByLabelText('Email');
    expect((screen.getByRole('button', { name: /place order/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/enter your address to see delivery options/i)).toBeTruthy();
  });
});
