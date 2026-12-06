// Shapes returned by the commerce API (see the Postman collection for examples). Money is always an integer in minor units.
export interface Currency { code: string; name: string; symbol: string; decimals: number; rate: string }
export interface StoreSettings {
  store_name?: string | null; store_description?: string | null; support_email?: string | null; support_phone?: string | null;
  logo_url?: string | null; announcement?: string | null; navigation?: { label: string; url: string }[] | null;
  banners?: unknown[] | null; social_links?: Record<string, string> | null; return_policy?: string | null; default_country?: string | null;
  ceo_name?: string | null; ceo_bio?: string | null; ceo_image_url?: string | null; homepage_videos?: string[] | null;
  runway?: Partial<RunwaySettings> | null;
}
export interface StoreInfo { name: string; base_currency: string; currencies: Currency[]; prices_include_tax: boolean; settings: StoreSettings }

export interface Category { id: number; parent_id: number | null; name: string; slug: string; image_url: string | null; description: string | null; children: Category[] }
export interface Rating { avg: number; count: number }
export interface ProductCard {
  id: number; name: string; slug: string; short_description: string | null; image: string | null; image_alt: string | null;
  hover_image?: string | null; hover_image_alt?: string | null; currency: string;
  price_from: number | null; original_price_from: number | null; on_sale: boolean; has_variants: boolean; default_variant_id: number | null;
  in_stock: boolean; is_featured: boolean; rating: Rating;
}
export interface Facets {
  options: Record<string, { value: string; swatch: string | null; count: number }[]>;
  categories: { id: number; name: string; slug: string; count: number }[];
  price_range: { currency: string; min: number | null; max: number | null };
}
export interface Paged { total: number; per_page: number; current_page: number; last_page: number }

export interface Variant {
  id: number; sku: string; title: string; option_values: Record<string, string>; price: number; original_price: number; on_sale: boolean;
  currency: string; in_stock: boolean; low_stock: number | null; weight_grams: number | null; images: { url: string; alt: string | null }[];
}
export interface ProductDetail {
  id: number; name: string; slug: string; sku: string | null; short_description: string | null; description: string | null;
  brand: { id: number; name: string; slug: string } | null; categories: { id: number; name: string; slug: string }[]; tags: string[];
  options: { name: string; values: { value: string; swatch: string | null }[] }[]; variants: Variant[];
  images: { url: string; alt: string | null; variant_id: number | null }[]; requires_shipping: boolean; min_per_order: number; max_per_order: number | null;
  rating: Rating; seo: { title: string; description: string; canonical_url: string | null; og_image: string | null; json_ld: unknown };
}
export interface Review { id: number; rating: number; title: string | null; body: string | null; author: string; created_at: string }

export interface CartItem {
  variant_id: number; product_id: number; name: string; slug: string; variant_title: string; sku: string; image_url: string | null;
  unit_price: number; original_price: number; on_sale: boolean; quantity: number; line_total: number; line_discount: number;
}
export interface Totals { subtotal: number; discount_total: number; shipping_total: number; tax_total: number; total: number; tax_inclusive: boolean }
export interface Cart {
  token: string; currency: string; discount_code: string | null; code_error: string | null; items: CartItem[];
  applied_discounts: { discount_id: number; name: string; code: string | null; type: string; amount: number; free_shipping: boolean }[];
  free_shipping: boolean; totals: Totals; warnings: { type: string; variant_id: number; message: string; available?: number }[]; needs_shipping: boolean;
}

export interface MapAddress {
  line1?: string; city?: string; region?: string | null; postal_code?: string | null; country?: string;
  latitude?: number | null; longitude?: number | null;
}
export interface Address extends MapAddress {
  id?: number; label?: string | null; first_name: string; last_name: string; phone?: string | null; line1: string; line2?: string | null; city: string;
  region?: string | null; postal_code?: string | null; country: string; is_default_shipping?: boolean; is_default_billing?: boolean;
}
export interface ShippingRate { id: string; label: string; carrier: string | null; price: number; currency: string; eta_min_days: number | null; eta_max_days: number | null; provider: string }
export interface PaymentMethod { code: string; name: string; instructions: string | null }
export interface PaymentInstructions {
  type: 'bank_transfer'; reference: string; amount: number; currency: string; bank_name: string; account_name: string; account_number: string;
  status: string; rejected_reason: string | null;
}
export interface Order {
  number: string; status: string; payment_status: string; fulfillment_status: string; currency: string; subtotal: number; discount_total: number;
  shipping_total: number; tax_total: number; total: number; amount_paid: number; balance_due: number; placed_at: string; paid_at: string | null;
  reserved_until: string | null; shipping_address: Address; shipping_method: { label: string | null; carrier: string | null } | null;
  items: { id: number; name: string; variant_title: string | null; sku: string; options: Record<string, string> | null; image_url: string | null; unit_price: number; quantity: number; total: number }[];
  timeline: { type: string; to: string | null; note: string | null; at: string }[];
  shipments: { carrier: string | null; service: string | null; tracking_number: string | null; tracking_url: string | null; status: string; shipped_at: string | null; delivered_at: string | null; estimated_delivery: string | null }[];
  payment_instructions: PaymentInstructions | null;
}
export type PaymentStart =
  | { type: 'redirect'; authorization_url: string; access_code: string; reference: string; payment_id: number }
  | { type: 'bank_transfer'; reference: string; amount: number; currency: string; bank_name: string; account_name: string; account_number: string; instructions: string | null; message: string; payment_id: number }
  | { type: 'manual'; reference: string; payment_id: number };

export interface User { id: number; name: string; email: string; phone: string | null; type: string; locale: string; marketing_opt_in: boolean; email_verified: boolean; has_google: boolean; permissions?: string[] }

export interface PostCard { id: number; title: string; slug: string; excerpt: string | null; cover_url: string | null; category: string | null; published_at: string }

// Runway (shoppable lookbook)
export interface LookPin { id: number; number: number; x: number; y: number; label: string; product_id: number; product_slug: string; variant_id: number | null }
export interface LookPiece extends ProductCard { variant_id: number | null; variant_title: string | null }
export interface Look { id: number; title: string; slug: string; image_url: string; instagram_handle: string | null; pins: LookPin[]; pieces: LookPiece[] }
export interface RunwaySettings { title: string; subtitle: string; desktop_style: 'cinema' | 'queue'; mobile_style: 'morph' | 'ring' | 'queue'; panel_radius: number }
