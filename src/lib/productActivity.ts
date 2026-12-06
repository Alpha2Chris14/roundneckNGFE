import type { ProductCard } from './types';

const productKey = (name: 'recent-products' | 'favorite-products', customerId: number | null) =>
  `roundneck.${name}:${customerId ?? 'guest'}`;

function isProductCard(product: unknown): product is ProductCard {
  if (!product || typeof product !== 'object') return false;
  const card = product as Partial<ProductCard>;
  return typeof card.id === 'number'
    && typeof card.name === 'string'
    && typeof card.slug === 'string'
    && (typeof card.image === 'string' || card.image === null)
    && (typeof card.image_alt === 'string' || card.image_alt === null)
    && typeof card.currency === 'string'
    && (typeof card.price_from === 'number' || card.price_from === null)
    && (typeof card.original_price_from === 'number' || card.original_price_from === null)
    && typeof card.in_stock === 'boolean';
}

function readProducts(key: string): ProductCard[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter(isProductCard);
  } catch {
    return [];
  }
}

function writeProducts(key: string, products: ProductCard[]): void {
  localStorage.setItem(key, JSON.stringify(products));
}

export function getRecentProducts(customerId: number | null): ProductCard[] {
  return readProducts(productKey('recent-products', customerId));
}

export function rememberProduct(product: ProductCard, customerId: number | null): void {
  const recent = getRecentProducts(customerId).filter((item) => item.id !== product.id);
  writeProducts(productKey('recent-products', customerId), [product, ...recent].slice(0, 8));
}

export function clearRecentProducts(customerId: number | null): void {
  localStorage.removeItem(productKey('recent-products', customerId));
}

export function getFavoriteProducts(customerId: number | null): ProductCard[] {
  return readProducts(productKey('favorite-products', customerId));
}

export function toggleFavoriteProduct(product: ProductCard, customerId: number | null): ProductCard[] {
  const key = productKey('favorite-products', customerId);
  const favorites = getFavoriteProducts(customerId);
  const next = favorites.some((item) => item.id === product.id)
    ? favorites.filter((item) => item.id !== product.id)
    : [product, ...favorites];
  writeProducts(key, next);
  return next;
}
