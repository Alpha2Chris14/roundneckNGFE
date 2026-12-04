import { storage } from './storage';
import { API_BASE } from './api';

type EventType = 'page_view' | 'product_view' | 'add_to_cart' | 'remove_from_cart' | 'checkout_start' | 'payment_submitted' | 'search';

/** Privacy-friendly first-party events. Nothing is sent until the visitor accepts. */
export function track(type: EventType, extra: { path?: string; product_id?: number; meta?: Record<string, string | number> } = {}) {
  if (storage.consent !== 'granted') return;
  const params = new URLSearchParams(window.location.search);
  const body = {
    session_id: storage.sessionId, type, path: extra.path ?? window.location.pathname, product_id: extra.product_id, meta: extra.meta,
    referrer: document.referrer || undefined,
    utm_source: params.get('utm_source') || undefined, utm_medium: params.get('utm_medium') || undefined, utm_campaign: params.get('utm_campaign') || undefined,
  };
  fetch(`${API_BASE}/t`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Consent': 'granted' }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);
}
