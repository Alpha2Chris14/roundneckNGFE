import { storage } from './storage';

// export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || 'http://roundneckngbe.test/api/v1';
const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');

export const API_BASE: string =
  envBase || (import.meta.env.DEV ? 'http://roundneckngbe.test/api/v1' : '');

if (!API_BASE) {
  throw new Error('VITE_API_BASE_URL was not set when this app was built.');
}

export class ApiError extends Error {
  status: number; code?: string; errors?: Record<string, string[]>; data?: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, errors?: Record<string, string[]>, data?: Record<string, unknown>) {
    super(message); this.status = status; this.code = code; this.errors = errors; this.data = data;
  }
  /** First validation message for a field, if any. */
  field(name: string): string | undefined { return this.errors?.[name]?.[0]; }
}

type QVal = string | number | boolean | null | undefined;
export interface RequestOpts {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  query?: Record<string, QVal | (string | number)[] | Record<string, string | string[]>>;
  /** which bearer token to send: the customer's (default), the staff member's, or none */
  auth?: 'customer' | 'staff' | 'none';
  headers?: Record<string, string>;
}

function qs(query?: RequestOpts['query']): string {
  if (!query) return '';
  const parts: string[] = [];
  const add = (k: string, v: unknown) => { if (v !== undefined && v !== null && v !== '') parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`); };
  for (const [k, v] of Object.entries(query)) {
    if (Array.isArray(v)) v.forEach((x) => add(`${k}[]`, x));
    else if (v && typeof v === 'object') {
      for (const [k2, v2] of Object.entries(v as Record<string, string | string[]>)) {
        if (Array.isArray(v2)) v2.forEach((x) => add(`${k}[${k2}][]`, x)); else add(`${k}[${k2}]`, v2);
      }
    } else add(k, v);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

export async function requestFull<T>(path: string, opts: RequestOpts = {}): Promise<{ body: T; headers: Headers; status: number }> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Session-Id': storage.sessionId, ...opts.headers };
  const cur = storage.currency; if (cur) headers['X-Currency'] = cur;
  const cart = storage.cartToken; if (cart) headers['X-Cart-Token'] = cart;
  const auth = opts.auth ?? 'customer';
  const token = auth === 'staff' ? storage.adminToken : auth === 'customer' ? storage.token : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (storage.consent === 'denied') headers['X-Consent'] = 'denied';

  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${path.replace(/^\//, '')}${qs(opts.query)}`, { method: opts.method ?? 'GET', headers, body });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  const newCart = res.headers.get('X-Cart-Token');
  if (newCart && newCart !== storage.cartToken) storage.cartToken = newCart;

  const text = await res.text();
  let json: unknown = null;
  if (text) { try { json = JSON.parse(text); } catch { json = text; } }

  if (!res.ok) {
    const j = (json && typeof json === 'object' ? json : {}) as { message?: string; code?: string; errors?: Record<string, string[]> };
    if (res.status === 401 && auth === 'customer' && token) { storage.token = null; window.dispatchEvent(new Event('auth:expired')); }
    if (res.status === 401 && auth === 'staff' && token) { storage.adminToken = null; window.dispatchEvent(new Event('admin:expired')); }
    throw new ApiError(res.status, j.message || `Request failed (${res.status})`, j.code, j.errors, j as Record<string, unknown>);
  }
  return { body: json as T, headers: res.headers, status: res.status };
}

export async function api<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  return (await requestFull<T>(path, opts)).body;
}

export async function download(path: string, opts: RequestOpts = {}): Promise<Blob> {
  const headers: Record<string, string> = { Accept: 'text/csv', 'X-Session-Id': storage.sessionId, ...opts.headers };
  const cur = storage.currency; if (cur) headers['X-Currency'] = cur;
  const auth = opts.auth ?? 'customer';
  const token = auth === 'staff' ? storage.adminToken : auth === 'customer' ? storage.token : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (storage.consent === 'denied') headers['X-Consent'] = 'denied';

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${path.replace(/^\//, '')}${qs(opts.query)}`, { method: opts.method ?? 'GET', headers });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (!res.ok) {
    const text = await res.text();
    let json: unknown = null;
    if (text) { try { json = JSON.parse(text); } catch { json = null; } }
    const j = (json && typeof json === 'object' ? json : {}) as { message?: string; code?: string; errors?: Record<string, string[]> };
    if (res.status === 401 && auth === 'customer' && token) { storage.token = null; window.dispatchEvent(new Event('auth:expired')); }
    if (res.status === 401 && auth === 'staff' && token) { storage.adminToken = null; window.dispatchEvent(new Event('admin:expired')); }
    throw new ApiError(res.status, j.message || `Request failed (${res.status})`, j.code, j.errors, j as Record<string, unknown>);
  }

  return res.blob();
}

/** Human-friendly message for any thrown value. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return 'Too many attempts. Please wait a minute and try again.';
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong';
}
