import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import Runway, { place } from '@/components/runway/Runway';
import { CartProvider, useCart } from '@/context/CartContext';
import { StoreProvider } from '@/context/StoreContext';
import { ToastProvider } from '@/context/ToastContext';
import type { Look, LookPiece, ProductCard, RunwaySettings } from '@/lib/types';

const card = (id: number, name: string, over: Partial<ProductCard> = {}): LookPiece => ({
  id, name, slug: name.toLowerCase().replace(/ /g, '-'), short_description: null, image: `https://cdn/${id}.jpg`, image_alt: null, currency: 'NGN', price_from: 700000, original_price_from: 850000,
  on_sale: true, has_variants: false, default_variant_id: id * 10, in_stock: true, is_featured: false, rating: { avg: 0, count: 0 }, variant_id: null, variant_title: null, ...over,
});
const look = (id: number, title: string, pieces: LookPiece[]): Look => ({
  id, title, slug: title.toLowerCase().replace(/ /g, '-'), image_url: `https://cdn/look${id}.png`, instagram_handle: 'velvetica.studio',
  pins: pieces.map((p, i) => ({ id: id * 100 + i, number: i + 1, x: 50, y: 20 + i * 30, label: p.name, product_id: p.id, product_slug: p.slug, variant_id: null })), pieces,
});
const looks = [look(1, 'The City Edit', [card(1, 'Air Jordan 12'), card(2, 'Tshirt'), card(3, 'Sweatshirt', { default_variant_id: null, has_variants: true })]), look(2, 'Studio Day', [card(4, 'Bomber')]), look(3, 'Night Run', [card(5, 'Cap')])];
const settings: RunwaySettings = { title: 'Try the Look.', subtitle: 'Styled head to toe.', desktop_style: 'cinema', mobile_style: 'morph', panel_radius: 20 };

const cartBody = { data: { token: 'c_1', currency: 'NGN', discount_code: null, code_error: null, items: [], applied_discounts: [], free_shipping: false, totals: { subtotal: 0, discount_total: 0, shipping_total: 0, tax_total: 0, total: 0, tax_inclusive: false }, warnings: [], needs_shipping: true } };
const storeBody = { data: { name: 'Shop', base_currency: 'NGN', currencies: [{ code: 'NGN', name: 'Naira', symbol: '₦', decimals: 2, rate: '1' }], prices_include_tax: false, settings: {} } };

function CartFlightProbe() {
  const { flight } = useCart();
  return <output data-testid="cart-flight">{flight?.image ?? ''}</output>;
}

function setup(s: RunwaySettings = settings, runwayLooks: Look[] = looks) {
  const calls: { url: string; method: string; body?: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input); calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined });
    const body = url.endsWith('/store') ? storeBody : cartBody;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json', 'X-Cart-Token': 'c_1' } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}><MemoryRouter><ToastProvider><StoreProvider><CartProvider><button data-cart-target /><CartFlightProbe /><Runway looks={runwayLooks} settings={s} /></CartProvider></StoreProvider></ToastProvider></MemoryRouter></QueryClientProvider>,
  );
  return calls;
}

describe('runway layout maths', () => {
  it('cinema: the active look is full size, neighbours recede on both sides', () => {
    const a = place(0, 'cinema'), r = place(1, 'cinema'), l = place(-1, 'cinema'), far = place(3, 'cinema');
    expect(a).toMatchObject({ x: 0, scale: 1, opacity: 1 });
    expect(r.x).toBeGreaterThan(0); expect(l.x).toBeLessThan(0); expect(r.x).toBe(-l.x);
    expect(r.scale).toBeLessThan(1); expect(far.scale).toBeLessThan(r.scale); expect(far.opacity).toBeLessThan(r.opacity);
    expect(a.z).toBeGreaterThan(r.z);
  });
  it('morph (phone): front model plus a peek of the next one, previous ones hidden', () => {
    expect(place(1, 'morph').opacity).toBeGreaterThan(0.5);
    expect(place(-1, 'morph').opacity).toBe(0);
    expect(place(2, 'morph').opacity).toBe(0);
  });
  it('gallery arc: sharp neighbors stay spaced while farther poses recede', () => {
    expect(place(1, 'ring').rotate).toBe(-13);
    expect(place(-1, 'ring').rotate).toBe(13);
    expect(place(0, 'ring').rotate).toBeCloseTo(0);
    expect(place(1, 'ring', 27).x).toBe(32);
    expect(place(-1, 'ring', 27).x).toBe(-32);
    expect(place(1, 'ring', 27).scale).toBeGreaterThan(place(0, 'ring', 27).scale);
    expect(place(1, 'ring', 27).opacity).toBe(1);
    expect(place(2, 'ring', 27).opacity).toBeLessThan(0.5);
    expect(place(3, 'ring', 27).opacity).toBe(0);
  });
  it('editorial trio: three full-size models have even, symmetric spacing', () => {
    expect(place(0, 'queue').scale).toBe(1);
    expect(place(1, 'queue').scale).toBe(place(0, 'queue').scale);
    expect(place(1, 'queue').x).toBe(-place(-1, 'queue').x);
    expect(place(2, 'queue').opacity).toBe(0);
  });
});

describe('Runway component', () => {
  it('shows the heading, the first look title, numbered pins and its pieces', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Try the Look.' })).toBeTruthy();
    expect(screen.getAllByText('The City Edit').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Pin 1: Air Jordan 12/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pin 3: Sweatshirt/ })).toBeTruthy();
    expect(screen.getByText('3 pieces')).toBeTruthy();
    expect(screen.getByText('@velvetica.studio')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Runway display style' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Catwalk Cinema' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('lets shoppers switch the runway presentation', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Gallery Arc' }));
    expect(screen.getByRole('button', { name: 'Gallery Arc' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Editorial Trio' }));
    expect(screen.getByRole('button', { name: 'Editorial Trio' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('animates ring cards as the selected look advances', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Gallery Arc' }));
    const firstCard = document.querySelector('[aria-label="1 of 3: The City Edit"]') as HTMLDivElement;
    const initialTransform = firstCard.style.transform;
    expect(firstCard.style.transition).toContain('transform 700ms');
    expect(firstCard.style.filter).toBe('none');
    fireEvent.click(screen.getByRole('button', { name: 'Next look' }));
    expect(firstCard.style.transform).not.toBe(initialTransform);
    expect(firstCard.style.filter).toBe('none');
  });

  it('only the active look has pins; moving on swaps pins, panel and progress label', () => {
    setup();
    expect(screen.queryByRole('button', { name: /Pin 1: Bomber/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next look' }));
    expect(screen.getByRole('button', { name: /Pin 1: Bomber/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pin 1: Air Jordan 12/ })).toBeNull();
    expect(screen.getByText('1 piece')).toBeTruthy();
    expect(screen.getByText('02')).toBeTruthy();
  });

  it('arrows loop at the ends and the keyboard works', () => {
    setup();
    const prev = screen.getByRole('button', { name: 'Previous look' }) as HTMLButtonElement;
    const next = screen.getByRole('button', { name: 'Next look' }) as HTMLButtonElement;
    expect(prev.disabled).toBe(false);
    fireEvent.click(prev);
    expect(screen.getByText('03')).toBeTruthy();
    const section = screen.getByRole('group', { hidden: true, name: /3 of 3/ }).closest('section') as HTMLElement;
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(screen.getByText('01')).toBeTruthy();
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(screen.getByText('02')).toBeTruthy();
    expect(prev.disabled).toBe(false);
    fireEvent.keyDown(section, { key: 'ArrowLeft' });
    expect(screen.getByText('01')).toBeTruthy();
  });

  it('swiping left moves to the next look', () => {
    setup();
    const stage = screen.getByRole('group', { hidden: true, name: /1 of 3/ }).parentElement!.parentElement as HTMLElement;
    fireEvent.pointerDown(stage, { clientX: 300 });
    fireEvent.pointerUp(stage, { clientX: 120 });
    expect(screen.getByText('02')).toBeTruthy();
  });

  it('tapping a pin highlights its product card', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Pin 2: Tshirt/ }));
    const card2 = document.getElementById('piece-2')!;
    expect(card2.className).toContain('ring-2');
    expect(document.getElementById('piece-1')!.className).not.toContain('ring-2');
  });

  it('the + button adds a single-variant piece to the cart through the API', async () => {
    const calls = setup();
    const piece = document.getElementById('piece-1')!;
    fireEvent.click(within(piece).getByRole('button', { name: /Add Air Jordan 12 to cart/ }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/cart/items'))).toBe(true));
    await waitFor(() => expect(screen.getByTestId('cart-flight').textContent).toBe('https://cdn/1.jpg'));
    const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/cart/items'))!;
    expect(JSON.parse(post.body!)).toEqual({ variant_id: 10, quantity: 1 });
  });

  it('pieces with several variants send the shopper to choose options instead', () => {
    setup();
    const piece = document.getElementById('piece-3')!;
    expect(within(piece).getByRole('button', { name: /Choose options for Sweatshirt/ })).toBeTruthy();
  });

  it('adds every explicitly mapped variant to the cart in one request', async () => {
    const mappedLook = look(9, 'Complete look', [
      { ...card(11, 'Blue joggers'), variant_id: 111, variant_title: 'Blue / Medium' },
      { ...card(12, 'Cream polo'), variant_id: 222, variant_title: 'Cream / Large' },
    ]);
    const calls = setup(settings, [mappedLook]);

    fireEvent.click(screen.getByRole('button', { name: 'Add all pieces to cart' }));

    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.url.endsWith('/cart/items/bulk'))).toBe(true));
    const request = calls.find((call) => call.method === 'POST' && call.url.endsWith('/cart/items/bulk'))!;
    expect(JSON.parse(request.body!)).toEqual({
      items: [{ variant_id: 111, quantity: 1 }, { variant_id: 222, quantity: 1 }],
    });
  });

  it('renders nothing when there are no looks', () => {
    const client = new QueryClient();
    const { container } = render(<QueryClientProvider client={client}><MemoryRouter><ToastProvider><StoreProvider><CartProvider><Runway looks={[]} settings={settings} /></CartProvider></StoreProvider></ToastProvider></MemoryRouter></QueryClientProvider>);
    expect(container.querySelector('section')).toBeNull();
  });
});
