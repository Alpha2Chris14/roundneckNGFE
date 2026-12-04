const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

export const storage = {
  get token() { return get('shop.token'); }, set token(v: string | null) { set('shop.token', v); },
  get adminToken() { return get('shop.adminToken'); }, set adminToken(v: string | null) { set('shop.adminToken', v); },
  get cartToken() { return get('shop.cartToken'); }, set cartToken(v: string | null) { set('shop.cartToken', v); },
  get currency() { return get('shop.currency'); }, set currency(v: string | null) { set('shop.currency', v); },
  get consent() { return get('shop.consent') as 'granted' | 'denied' | null; }, set consent(v: 'granted' | 'denied' | null) { set('shop.consent', v); },
  get sessionId() {
    let id = get('shop.session');
    if (!id) { id = 's' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); set('shop.session', id); }
    return id;
  },
  /** Guest order tokens (needed to track / pay / upload proof for guest orders). */
  orderToken(number: string): string | null {
    try { return (JSON.parse(get('shop.orders') || '{}') as Record<string, string>)[number] ?? null; } catch { return null; }
  },
  saveOrderToken(number: string, token: string) {
    let map: Record<string, string> = {};
    try { map = JSON.parse(get('shop.orders') || '{}'); } catch { /* ignore */ }
    map[number] = token;
    set('shop.orders', JSON.stringify(map));
  },
};
