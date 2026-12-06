import { describe, expect, it, vi } from 'vitest';
import { ApiError, api, download, requestFull } from '@/lib/api';
import { formatMoney, toMajor, toMinor } from '@/lib/money';
import { storage } from '@/lib/storage';

const respond = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

describe('money', () => {
  it('formats integer minor units using the currency decimals', () => {
    expect(formatMoney(700000, 'NGN', [{ code: 'NGN', decimals: 2, name: '', symbol: '', rate: '1' }])).toMatch(/7,000\.00/);
    expect(formatMoney(1500, 'JPY', [{ code: 'JPY', decimals: 0, name: '', symbol: '', rate: '1' }])).toMatch(/1,500/);
    expect(formatMoney(null, 'NGN')).toBe('');
  });
  it('converts between what customers type and what the API wants', () => {
    expect(toMinor('15500.00')).toBe(1550000);
    expect(toMinor('19.99')).toBe(1999);
    expect(toMinor(0.1 + 0.2)).toBe(30);   // no floating point drift
    expect(toMajor(1550000)).toBe('15500.00');
  });
});

describe('api client', () => {
  it('sends auth, currency, cart token and session headers, and remembers the cart token the server returns', async () => {
    storage.token = 'tok_customer'; storage.currency = 'USD'; storage.cartToken = 'c_old';
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(200, { data: 1 }, { 'X-Cart-Token': 'c_new' }));
    await api('cart');
    const [url, init] = f.mock.calls[0];
    const h = init!.headers as Record<string, string>;
    expect(String(url)).toMatch(/\/cart$/);
    expect(h.Authorization).toBe('Bearer tok_customer');
    expect(h['X-Currency']).toBe('USD');
    expect(h['X-Cart-Token']).toBe('c_old');
    expect(h['X-Session-Id']).toBeTruthy();
    expect(h.Accept).toBe('application/json');
    expect(storage.cartToken).toBe('c_new');
  });

  it('uses the staff token only for staff calls and nothing for public calls', async () => {
    storage.token = 'cust'; storage.adminToken = 'staff';
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respond(200, {}));
    await api('admin/orders', { auth: 'staff' });
    await api('store', { auth: 'none' });
    expect((f.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe('Bearer staff');
    expect((f.mock.calls[1][1]!.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('encodes nested filters the way the API expects', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(200, {}));
    await api('products', { auth: 'none', query: { q: 'tee shirt', page: 2, in_stock: 1, options: { Size: ['M', 'L'], Color: 'Black' }, empty: '', nothing: undefined } });
    const url = decodeURIComponent(String(f.mock.calls[0][0]));
    expect(url).toContain('q=tee shirt');
    expect(url).toContain('options[Size][]=M');
    expect(url).toContain('options[Size][]=L');
    expect(url).toContain('options[Color]=Black');
    expect(url).not.toContain('empty');
    expect(url).not.toContain('nothing');
  });

  it('turns validation errors into ApiError with per-field messages', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(422, { message: 'Invalid', errors: { 'shipping_address.line1': ['Required'] } }));
    const e = (await api('checkout', { method: 'POST', body: {} }).catch((x: unknown) => x)) as ApiError;
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(422);
    expect(e.field('shipping_address.line1')).toBe('Required');
  });

  it('keeps the business error code and exposes the body (e.g. 301 redirect_to)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(respond(422, { message: 'Only 1 left', code: 'insufficient_stock' })).mockResolvedValueOnce(respond(301, { redirect_to: 'new-slug' }));
    const a = (await api('checkout', { method: 'POST' }).catch((x: unknown) => x)) as ApiError;
    expect(a.code).toBe('insufficient_stock');
    const b = (await api('products/old').catch((x: unknown) => x)) as ApiError;
    expect(b.status).toBe(301);
    expect(b.data?.redirect_to).toBe('new-slug');
  });

  it('drops an expired customer token and tells the app', async () => {
    storage.token = 'expired';
    const seen = vi.fn(); window.addEventListener('auth:expired', seen);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(401, { message: 'Unauthenticated.' }));
    await api('orders').catch(() => undefined);
    expect(storage.token).toBeNull();
    expect(seen).toHaveBeenCalled();
  });

  it('reports a friendly error when the server is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const e = (await requestFull('store').catch((x: unknown) => x)) as ApiError;
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(0);
    expect(e.message).toMatch(/reach the server/i);
  });

  it('downloads a staff-only CSV with the staff bearer token', async () => {
    storage.adminToken = 'staff-download-token';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('date,orders\n2026-12-01,2', { status: 200, headers: { 'Content-Type': 'text/csv' } }));
    const file = await download('admin/analytics/export/sales', { auth: 'staff', query: { from: '2026-12-01' } });
    expect(file.size).toBeGreaterThan(0);
    expect(file.type).toBe('text/csv');
    expect((fetchMock.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe('Bearer staff-download-token');
    expect(String(fetchMock.mock.calls[0][0])).toContain('from=2026-12-01');
  });

  it('expires the staff session when a protected download returns 401', async () => {
    storage.adminToken = 'expired-staff-token';
    const seen = vi.fn(); window.addEventListener('admin:expired', seen);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(401, { message: 'Unauthenticated.' }));
    const error = (await download('admin/analytics/export/sales', { auth: 'staff' }).catch((x: unknown) => x)) as ApiError;
    expect(error.status).toBe(401);
    expect(storage.adminToken).toBeNull();
    expect(seen).toHaveBeenCalled();
  });

  it('keeps guest order tokens per order number', () => {
    storage.saveOrderToken('SO-1', 'tokA'); storage.saveOrderToken('SO-2', 'tokB');
    expect(storage.orderToken('SO-1')).toBe('tokA');
    expect(storage.orderToken('SO-2')).toBe('tokB');
    expect(storage.orderToken('SO-3')).toBeNull();
  });
});
