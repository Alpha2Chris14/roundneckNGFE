import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api, download, errorMessage } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { Empty, ErrorBox, Field, PageLoader, StatusBadge } from '@/components/ui';
import { toMajor, toMinor } from '@/lib/money';
import type { MapAddress } from '@/lib/types';
import { MapAddressSelector } from '@/components/MapAddressSelector';

type Row = Record<string, unknown>;
type FieldKind = 'text' | 'email' | 'number' | 'money' | 'textarea' | 'json' | 'checkbox' | 'select' | 'multiselect' | 'map-address' | 'file';
interface FormField {
  name: string;
  label: string;
  kind?: FieldKind;
  required?: boolean;
  multiple?: boolean;
  accept?: string;
  options?: string[];
  placeholder?: string;
  hint?: string;
}
interface RowAction {
  label: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: (row: Row, values?: Record<string, string>) => string;
  fields?: FormField[];
  body?: (row: Row) => Record<string, unknown>;
  success: string;
  danger?: boolean;
  fileTransfer?: boolean;
}
interface ResourceConfig {
  key: string;
  label: string;
  path: string;
  description: string;
  columns: { key: string; label: string; kind?: 'money' | 'status' | 'date' }[];
  idKey?: string;
  createPath?: string;
  createMethod?: 'POST' | 'PUT';
  createFields?: FormField[];
  updatePath?: (row: Row) => string;
  updateMethod?: 'PUT' | 'PATCH';
  updateFields?: FormField[];
  deletePath?: (row: Row) => string;
  actions?: RowAction[];
  toolbarActions?: RowAction[];
  query?: Record<string, string | number>;
  downloadPath?: string;
}

const field = (name: string, label: string, kind: FieldKind = 'text', required = false, hint?: string): FormField => ({ name, label, kind, required, hint });
const idOf = (row: Row, key = 'id') => String(row[key] ?? '');
const detailPath = (base: string, key = 'id') => (row: Row) => `${base}/${encodeURIComponent(idOf(row, key))}`;
const orderTransitions: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled', 'failed', 'on_hold'],
  confirmed: ['processing', 'shipped', 'cancelled', 'on_hold', 'refunded'],
  processing: ['shipped', 'cancelled', 'on_hold', 'refunded'],
  on_hold: ['pending', 'confirmed', 'processing', 'cancelled'],
  shipped: ['delivered', 'refunded'],
  delivered: ['completed', 'refunded'],
  completed: ['refunded'],
  failed: ['pending', 'cancelled'],
  cancelled: [],
  refunded: [],
};

function choicesFor(item: FormField, resourceKey: string, row: Row | null, actionLabel?: string): string[] {
  if (item.options) return item.options;
  if (item.name === 'status') {
    if (resourceKey === 'orders' && actionLabel === 'Change status') return orderTransitions[String(row?.status ?? '')] ?? [];
    if (resourceKey === 'products') return ['draft', 'active', 'archived'];
    if (resourceKey === 'customers' || resourceKey === 'staff') return ['active', 'suspended'];
    if (resourceKey === 'posts') return ['draft', 'scheduled', 'published'];
    if (resourceKey === 'pages') return ['draft', 'published'];
    if (resourceKey === 'reviews') return ['approved', 'rejected'];
  }
  if (item.name === 'type') {
    if (resourceKey === 'inventory') return ['adjustment', 'restock', 'correction'];
    if (resourceKey === 'collections') return ['manual', 'rule'];
    if (resourceKey === 'discounts') return ['percentage', 'fixed', 'free_shipping', 'buy_x_get_y'];
  }
  if (item.name === 'action' && resourceKey === 'products') {
    return ['publish', 'draft', 'archive', 'feature', 'unfeature', 'add_category', 'adjust_price_percent'];
  }
  return [];
}

const resources: Record<string, ResourceConfig[]> = {
  orders: [{
    key: 'orders', label: 'Orders', path: 'admin/orders', description: 'Review orders, update fulfilment, issue refunds and create shipments.',
    columns: [{ key: 'number', label: 'Order' }, { key: 'email', label: 'Customer' }, { key: 'payment_status', label: 'Payment', kind: 'status' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'total', label: 'Total', kind: 'money' }, { key: 'placed_at', label: 'Placed', kind: 'date' }],
    actions: [
      { label: 'Change status', method: 'POST', path: (row) => `admin/orders/${idOf(row)}/status`, fields: [field('status', 'New status', 'select', true), field('note', 'Note', 'textarea'), field('override', 'Override business rules', 'checkbox')], success: 'Order status updated.' },
      { label: 'Add note', method: 'POST', path: (row) => `admin/orders/${idOf(row)}/notes`, fields: [field('note', 'Note', 'textarea', true), field('visible_to_customer', 'Visible to customer', 'checkbox')], success: 'Order note added.' },
      { label: 'Refund', method: 'POST', path: (row) => `admin/orders/${idOf(row)}/refund`, fields: [field('amount', 'Amount to refund', 'money', true), field('reason', 'Reason', 'text', true), field('restock', 'Restock items', 'checkbox'), field('items', 'Refund line items (JSON)', 'json')], success: 'Refund submitted.' },
      { label: 'Create shipment', method: 'POST', path: (row) => `admin/orders/${idOf(row)}/shipments`, fields: [field('items', 'Shipment items (JSON)', 'json', true), field('carrier', 'Carrier'), field('service', 'Service'), field('tracking_number', 'Tracking number'), field('tracking_url', 'Tracking URL'), field('estimated_delivery', 'Estimated delivery', 'text')], success: 'Shipment created.' },
    ],
  }],
  products: [
    { key: 'products', label: 'Products', path: 'admin/products', description: 'Manage your catalog, pricing, availability and product variants.', query: { per_page: 20 }, columns: [{ key: 'image', label: 'Image' }, { key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'base_price', label: 'Price', kind: 'money' }, { key: 'variants_count', label: 'Variants' }], createPath: 'admin/products', createFields: [field('name', 'Product name', 'text', true), field('slug', 'Slug', 'text', true), field('sku', 'SKU', 'text', true), field('currency', 'Currency code', 'text', true), field('base_price', 'Base price (minor units)', 'number', true), field('sale_price', 'Sale price (minor units)', 'number'), field('status', 'Status', 'select', true), field('short_description', 'Short description', 'textarea'), field('description', 'Description', 'textarea'), field('category_ids', 'Category IDs (JSON array)', 'json'), field('tags', 'Tags (JSON array)', 'json'), field('options', 'Options (JSON array)', 'json'), field('variants', 'Variants (JSON array)', 'json')], updatePath: detailPath('admin/products'), updateMethod: 'PUT', updateFields: [field('name', 'Product name'), field('base_price', 'Base price (minor units)', 'number'), field('status', 'Status', 'select')], deletePath: detailPath('admin/products'), downloadPath: 'admin/products-export', actions: [{ label: 'Bulk action', method: 'POST', path: () => 'admin/products/bulk', fields: [field('ids', 'Product IDs (JSON array)', 'json', true), field('action', 'Action', 'select', true), field('percent', 'Discount percent', 'number')], success: 'Bulk action applied.' }, { label: 'Generate variants', method: 'POST', path: () => 'admin/products/generate-variants', fields: [field('sku_prefix', 'SKU prefix', 'text', true), field('options', 'Options (JSON)', 'json', true)], success: 'Variants generated.' }] },
    { key: 'categories', label: 'Categories', path: 'admin/categories', description: 'Organize products into storefront categories.', columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'products_count', label: 'Products' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/categories', createFields: [field('name', 'Name', 'text', true), field('parent_id', 'Parent category ID', 'number'), field('description', 'Description', 'textarea'), field('position', 'Position', 'number'), field('is_active', 'Active', 'checkbox'), field('meta_title', 'SEO title'), field('meta_description', 'SEO description', 'textarea')], updatePath: detailPath('admin/categories'), updateMethod: 'PUT', updateFields: [field('name', 'Name'), field('is_active', 'Active', 'checkbox')], deletePath: detailPath('admin/categories') },
    { key: 'brands', label: 'Brands', path: 'admin/brands', description: 'Manage product brands.', columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }], createPath: 'admin/brands', createFields: [field('name', 'Brand name', 'text', true)] },
    { key: 'collections', label: 'Collections', path: 'admin/collections', description: 'Create rule-based product collections.', columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'type', label: 'Type' }, { key: 'products_count', label: 'Products' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/collections', createFields: [field('name', 'Name', 'text', true), field('type', 'Type', 'select', true), field('rules', 'Rules (JSON object)', 'json'), field('is_active', 'Active', 'checkbox')], deletePath: detailPath('admin/collections') },
  ],
  inventory: [{ key: 'inventory', label: 'Inventory', path: 'admin/inventory', description: 'Check available stock and record inventory adjustments.', query: { per_page: 20 }, columns: [{ key: 'product', label: 'Product' }, { key: 'title', label: 'Variant' }, { key: 'sku', label: 'SKU' }, { key: 'on_hand', label: 'On hand' }, { key: 'reserved', label: 'Reserved' }, { key: 'available', label: 'Available' }, { key: 'low', label: 'Low stock' }], actions: [{ label: 'Adjust stock', method: 'POST', path: (row) => `admin/inventory/${idOf(row, 'variant_id')}/adjust`, fields: [field('on_hand', 'New on-hand quantity', 'number', true), field('reason', 'Reason', 'text', true), field('type', 'Adjustment type', 'select', true)], success: 'Inventory adjusted.' }] }],
  customers: [{ key: 'customers', label: 'Customers', path: 'admin/customers', description: 'Review customer accounts and access their purchase journey.', query: { per_page: 20 }, columns: [{ key: 'name', label: 'Customer' }, { key: 'email', label: 'Email' }, { key: 'orders_count', label: 'Orders' }, { key: 'total_spent', label: 'Lifetime value', kind: 'money' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'created_at', label: 'Joined', kind: 'date' }], updatePath: detailPath('admin/customers'), updateMethod: 'PUT', updateFields: [field('status', 'Account status', 'select', true)], downloadPath: 'admin/customers-export', actions: [{ label: 'Customer journey', method: 'GET', path: (row) => `admin/analytics/customers/${idOf(row)}/journey`, success: 'Customer journey loaded.' }] }],
  payments: [
    { key: 'payments', label: 'Payments', path: 'admin/payments', description: 'Review payment attempts, pending transfers, payment methods and bank accounts.', columns: [{ key: 'id', label: 'Payment' }, { key: 'order_number', label: 'Order' }, { key: 'method', label: 'Method' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'amount', label: 'Amount', kind: 'money' }, { key: 'created_at', label: 'Date', kind: 'date' }] },
    { key: 'pending-transfers', label: 'Transfers to verify', path: 'admin/payments/pending-transfers', description: 'Approve or reject customer-submitted bank transfers.', columns: [{ key: 'id', label: 'Payment' }, { key: 'order_number', label: 'Order' }, { key: 'reference', label: 'Reference' }, { key: 'amount', label: 'Amount', kind: 'money' }, { key: 'status', label: 'Status', kind: 'status' }], actions: [{ label: 'Approve transfer', method: 'POST', path: (row) => `admin/payments/${idOf(row)}/approve`, fields: [field('received_amount', 'Amount received', 'money')], success: 'Transfer approved.' }, { label: 'Reject transfer', method: 'POST', path: (row) => `admin/payments/${idOf(row)}/reject`, fields: [field('reason', 'Reason', 'text', true)], success: 'Transfer rejected.', danger: true }] },
    { key: 'payment-methods', label: 'Payment methods', path: 'admin/payment-methods', description: 'Configure checkout payment methods.', columns: [{ key: 'code', label: 'Code' }, { key: 'display_name', label: 'Name' }, { key: 'is_active', label: 'Active' }, { key: 'position', label: 'Position' }], createPath: 'admin/payment-methods', createFields: [field('code', 'Code', 'text', true), field('name', 'Name', 'text', true), field('display_name', 'Display name')], updatePath: detailPath('admin/payment-methods'), updateMethod: 'PUT', updateFields: [field('display_name', 'Display name'), field('instructions', 'Instructions', 'textarea'), field('currencies', 'Currencies (JSON array)', 'json'), field('countries', 'Countries (JSON array)', 'json'), field('min_amount', 'Minimum amount', 'number'), field('max_amount', 'Maximum amount', 'number'), field('fee_percent_bps', 'Fee percent (basis points)', 'number'), field('fee_fixed', 'Fixed fee', 'number'), field('is_active', 'Active', 'checkbox'), field('position', 'Position', 'number')] },
    { key: 'bank-accounts', label: 'Bank accounts', path: 'admin/bank-accounts', description: 'Manage bank transfer accounts.', columns: [{ key: 'bank_name', label: 'Bank' }, { key: 'account_name', label: 'Account name' }, { key: 'account_number', label: 'Account number' }, { key: 'currency', label: 'Currency' }, { key: 'country', label: 'Country' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/bank-accounts', createFields: [field('bank_name', 'Bank name', 'text', true), field('account_name', 'Account name', 'text', true), field('account_number', 'Account number', 'text', true), field('currency', 'Currency', 'text', true), field('country', 'Country', 'text', true), field('instructions', 'Instructions', 'textarea'), field('is_active', 'Active', 'checkbox')], updatePath: detailPath('admin/bank-accounts'), updateMethod: 'PUT', updateFields: [field('is_active', 'Active', 'checkbox')], deletePath: detailPath('admin/bank-accounts') },
  ],
  discounts: [{ key: 'discounts', label: 'Discounts', path: 'admin/discounts', description: 'Create and manage discount codes and automatic promotions.', columns: [{ key: 'name', label: 'Name' }, { key: 'code', label: 'Code' }, { key: 'type', label: 'Type' }, { key: 'value', label: 'Value' }, { key: 'usage_count', label: 'Uses' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/discounts', createFields: [field('name', 'Name', 'text', true), field('code', 'Code'), field('type', 'Type', 'select', true), field('value', 'Value', 'number', true), field('is_automatic', 'Automatic discount', 'checkbox'), field('min_subtotal', 'Minimum subtotal', 'number'), field('applies_to', 'Applies to (JSON)', 'json'), field('combinable', 'Can combine', 'checkbox'), field('priority', 'Priority', 'number'), field('starts_at', 'Starts at'), field('ends_at', 'Ends at'), field('usage_limit', 'Usage limit', 'number'), field('per_customer_limit', 'Limit per customer', 'number'), field('first_order_only', 'First order only', 'checkbox'), field('applies_to_sale_items', 'Include sale items', 'checkbox'), field('countries', 'Countries (JSON array)', 'json'), field('is_active', 'Active', 'checkbox')], updatePath: detailPath('admin/discounts'), updateMethod: 'PUT', updateFields: [field('usage_limit', 'Usage limit', 'number'), field('is_active', 'Active', 'checkbox')], deletePath: detailPath('admin/discounts'), actions: [{ label: 'Generate discount codes', method: 'POST', path: () => 'admin/discounts', fields: [field('name', 'Name', 'text', true), field('type', 'Type', 'select', true), field('value', 'Value', 'number', true), field('usage_limit', 'Usage limit per code', 'number'), field('generate', 'Number of codes', 'number', true)], success: 'Discount codes generated.' }] }],
  content: [
    { key: 'posts', label: 'Blog posts', path: 'admin/posts', description: 'Publish and manage store blog posts.', columns: [{ key: 'title', label: 'Title' }, { key: 'slug', label: 'Slug' }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'published_at', label: 'Published', kind: 'date' }], createPath: 'admin/posts', createFields: [field('title', 'Title', 'text', true), field('slug', 'Slug', 'text', true), field('excerpt', 'Excerpt', 'textarea'), field('body', 'Body', 'textarea', true), field('cover_url', 'Cover image URL'), field('category', 'Category'), field('tags', 'Tags (JSON array)', 'json'), field('related_product_ids', 'Related product IDs (JSON array)', 'json'), field('status', 'Status', 'select', true), field('published_at', 'Publish date'), field('meta_title', 'SEO title'), field('meta_description', 'SEO description', 'textarea'), field('canonical_url', 'Canonical URL'), field('og_image_url', 'Social image URL')], updatePath: detailPath('admin/posts'), updateMethod: 'PUT', updateFields: [field('title', 'Title'), field('status', 'Status', 'select')], deletePath: detailPath('admin/posts') },
    { key: 'pages', label: 'Pages', path: 'admin/pages', description: 'Create and edit storefront pages.', columns: [{ key: 'title', label: 'Title' }, { key: 'slug', label: 'Slug' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'updated_at', label: 'Updated', kind: 'date' }], createPath: 'admin/pages', createFields: [field('title', 'Title', 'text', true), field('slug', 'Slug', 'text', true), field('body', 'Body', 'textarea', true), field('status', 'Status', 'select', true), field('meta_title', 'SEO title'), field('meta_description', 'SEO description', 'textarea')], updatePath: detailPath('admin/pages'), updateMethod: 'PUT', updateFields: [field('title', 'Title'), field('body', 'Body', 'textarea'), field('status', 'Status', 'select')], deletePath: detailPath('admin/pages') },
    { key: 'reviews', label: 'Reviews', path: 'admin/reviews', description: 'Moderate customer product reviews.', columns: [{ key: 'product_name', label: 'Product' }, { key: 'author', label: 'Customer' }, { key: 'rating', label: 'Rating' }, { key: 'title', label: 'Title' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'created_at', label: 'Date', kind: 'date' }], actions: [{ label: 'Moderate review', method: 'POST', path: (row) => `admin/reviews/${idOf(row)}/moderate`, fields: [field('status', 'Decision', 'select', true)], success: 'Review moderation saved.' }] },
  ],
  support: [{ key: 'conversations', label: 'Conversations', path: 'admin/support/conversations', description: 'Read customer conversations, assign staff and respond to support requests.', columns: [{ key: 'customer_name', label: 'Customer' }, { key: 'email', label: 'Email' }, { key: 'subject', label: 'Conversation' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'updated_at', label: 'Updated', kind: 'date' }], actions: [{ label: 'Reply', method: 'POST', path: (row) => `admin/support/conversations/${idOf(row)}/reply`, fields: [field('message', 'Reply', 'textarea', true), field('internal', 'Internal note only', 'checkbox')], success: 'Reply sent.' }, { label: 'Change status', method: 'PUT', path: (row) => `admin/support/conversations/${idOf(row)}`, fields: [field('status', 'Status', 'select', true), field('assigned_to', 'Assigned staff ID', 'number')], success: 'Conversation updated.' }] }],
  team: [
    { key: 'staff', label: 'Staff', path: 'admin/staff', description: 'Invite staff members and manage their roles and access.', columns: [{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'roles', label: 'Roles' }], actions: [{ label: 'Invite staff', method: 'POST', path: () => 'admin/staff/invite', fields: [field('email', 'Email', 'email', true), field('name', 'Name', 'text', true), field('role_ids', 'Role IDs (JSON array)', 'json', true)], success: 'Staff invitation sent.' }, { label: 'Update staff access', method: 'PUT', path: (row) => `admin/staff/${idOf(row)}`, fields: [field('role_ids', 'Role IDs (JSON array)', 'json', true), field('status', 'Account status', 'select')], success: 'Staff account updated.' }] },
    { key: 'roles', label: 'Roles', path: 'admin/roles', description: 'Define role-based access to protected staff operations.', columns: [{ key: 'name', label: 'Role' }, { key: 'description', label: 'Description' }, { key: 'users_count', label: 'Staff' }, { key: 'permissions_count', label: 'Permissions' }], createPath: 'admin/roles', createFields: [field('name', 'Role name', 'text', true), field('description', 'Description', 'textarea'), field('permissions', 'Permissions', 'multiselect')], updatePath: detailPath('admin/roles'), updateMethod: 'PUT', updateFields: [field('name', 'Role name'), field('permissions', 'Permissions', 'multiselect')], deletePath: detailPath('admin/roles') },
    { key: 'permissions', label: 'Permissions', path: 'admin/permissions', description: 'Review available permissions grouped by domain.', columns: [{ key: 'key', label: 'Area' }, { key: 'value', label: 'Available permissions' }] },
  ],
  settings: [
    { key: 'settings', label: 'Store settings', path: 'admin/settings', description: 'Update storefront details, contact links, founder profile, and homepage video links.', columns: [{ key: 'key', label: 'Setting' }, { key: 'value', label: 'Value' }], createPath: 'admin/settings', createMethod: 'PUT', createFields: [field('settings', 'Settings to update (JSON object)', 'json', true, 'Add one setting per line. Use homepage_videos = ["https://www.instagram.com/reel/..."] for video links.')] },
    { key: 'currencies', label: 'Currencies', path: 'admin/currencies', description: 'Manage currencies and their conversion rates.', columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }, { key: 'symbol', label: 'Symbol' }, { key: 'rate', label: 'Rate' }, { key: 'is_enabled', label: 'Enabled' }], createPath: 'admin/currencies', createFields: [field('code', 'Code', 'text', true), field('name', 'Name', 'text', true), field('symbol', 'Symbol', 'text', true), field('decimals', 'Decimals', 'number', true), field('rate', 'Rate', 'number', true), field('is_enabled', 'Enabled', 'checkbox')] },
    { key: 'tax-rates', label: 'Tax rates', path: 'admin/tax-rates', description: 'Manage tax rates by country, region and tax class.', columns: [{ key: 'name', label: 'Name' }, { key: 'country', label: 'Country' }, { key: 'region', label: 'Region' }, { key: 'rate_bps', label: 'Rate (bps)' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/tax-rates', createFields: [field('name', 'Name', 'text', true), field('country', 'Country', 'text', true), field('region', 'Region'), field('tax_class', 'Tax class'), field('rate_bps', 'Rate (basis points)', 'number', true), field('applies_to_shipping', 'Applies to shipping', 'checkbox'), field('is_active', 'Active', 'checkbox'), field('priority', 'Priority', 'number')], updatePath: detailPath('admin/tax-rates'), updateMethod: 'PUT', updateFields: [field('name', 'Name'), field('rate_bps', 'Rate (basis points)', 'number')], deletePath: detailPath('admin/tax-rates') },
    { key: 'locations', label: 'Locations', path: 'admin/locations', description: 'Configure fulfilment and stock locations.', columns: [{ key: 'name', label: 'Name' }, { key: 'code', label: 'Code' }, { key: 'address', label: 'Address' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/locations', createFields: [field('name', 'Name', 'text', true), field('code', 'Code', 'text', true), field('address', 'Choose location on map', 'map-address'), field('is_active', 'Active', 'checkbox')], updatePath: detailPath('admin/locations'), updateMethod: 'PUT', updateFields: [field('name', 'Name'), field('code', 'Code'), field('address', 'Choose location on map', 'map-address'), field('is_active', 'Active', 'checkbox')] },
    { key: 'shipping-zones', label: 'Shipping zones', path: 'admin/shipping/zones', description: 'Configure delivery zones and methods.', columns: [{ key: 'name', label: 'Zone' }, { key: 'countries', label: 'Countries' }, { key: 'priority', label: 'Priority' }, { key: 'is_active', label: 'Active' }], createPath: 'admin/shipping/zones', createFields: [field('name', 'Zone name', 'text', true), field('countries', 'Countries (JSON array)', 'json'), field('regions', 'Regions (JSON array)', 'json'), field('postcodes', 'Postcodes (JSON array)', 'json'), field('priority', 'Priority', 'number'), field('is_active', 'Active', 'checkbox')], updatePath: detailPath('admin/shipping/zones'), updateMethod: 'PUT', updateFields: [field('priority', 'Priority', 'number'), field('is_active', 'Active', 'checkbox')], deletePath: detailPath('admin/shipping/zones') },
    { key: 'audit-logs', label: 'Audit log', path: 'admin/audit-logs', description: 'Review security-sensitive staff and store changes.', columns: [{ key: 'event', label: 'Event' }, { key: 'actor', label: 'Staff' }, { key: 'subject', label: 'Record' }, { key: 'created_at', label: 'Date', kind: 'date' }] },
  ],
  notifications: [
    { key: 'notifications', label: 'My notifications', path: 'admin/notifications', description: 'Staff alerts and operational updates.', columns: [{ key: 'title', label: 'Notification' }, { key: 'message', label: 'Details' }, { key: 'created_at', label: 'Date', kind: 'date' }, { key: 'read_at', label: 'Read', kind: 'date' }], actions: [{ label: 'Mark as read', method: 'POST', path: (row) => `admin/notifications/${idOf(row)}/read`, body: () => ({}), success: 'Notification marked as read.' }] },
    { key: 'notification-templates', label: 'Email templates', path: 'admin/notification-templates', description: 'Edit transactional email templates or restore their defaults.', columns: [{ key: 'key', label: 'Template' }, { key: 'subject', label: 'Subject' }, { key: 'is_active', label: 'Active' }], updatePath: detailPath('admin/notification-templates', 'key'), updateMethod: 'PUT', updateFields: [field('subject', 'Subject', 'text', true), field('body', 'Email body', 'textarea', true), field('is_active', 'Active', 'checkbox')], actions: [{ label: 'Reset template', method: 'DELETE', path: (row) => `admin/notification-templates/${encodeURIComponent(idOf(row, 'key'))}`, success: 'Template reset to default.', danger: true }] },
    { key: 'notification-logs', label: 'Delivery log', path: 'admin/notification-logs', description: 'Review transactional email delivery results.', columns: [{ key: 'template', label: 'Template' }, { key: 'recipient', label: 'Recipient' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'created_at', label: 'Date', kind: 'date' }] },
  ],
};

const sectionTitles: Record<string, string> = { orders: 'Orders', products: 'Catalog & inventory', inventory: 'Inventory', customers: 'Customers', payments: 'Payments', discounts: 'Discounts', content: 'Content & reviews', support: 'Support inbox', team: 'Team & roles', settings: 'Store settings', notifications: 'Notifications' };

function rowsFrom(payload: unknown): Row[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as Row).data;
  if (Array.isArray(data)) return data.filter((row): row is Row => typeof row === 'object' && row !== null);
  if (data && typeof data === 'object' && Array.isArray((data as Row).data)) return ((data as Row).data as unknown[]).filter((row): row is Row => typeof row === 'object' && row !== null);
  if (data && typeof data === 'object') return Object.entries(data as Row).map(([key, value]) => ({ key, value }));
  return [];
}

function inputValue(row: Row | null, item: FormField, decimals: number): string {
  const current = row?.[item.name];
  if (current === undefined || current === null) return item.kind === 'checkbox' ? 'false' : '';
  if (item.kind === 'money' && typeof current === 'number') return toMajor(current, decimals);
  if (item.kind === 'map-address' && typeof current === 'object') return JSON.stringify(current);
  if (item.kind === 'multiselect') {
    const selected = Array.isArray(current) ? current.map((value) => {
      if (typeof value === 'string') return value;
      if (typeof value === 'object' && value !== null && typeof (value as Row).name === 'string') return (value as Row).name as string;
      return '';
    }).filter(Boolean) : [];
    return JSON.stringify(selected);
  }
  if (item.kind === 'json') {
    if (item.name === 'items' && Array.isArray(current)) {
      return current.map((value) => {
        const row = value as Row;
        return `${row.order_item_id ?? ''}, ${row.quantity ?? ''}`;
      }).join('\n');
    }
    if (Array.isArray(current)) return current.map((value) => typeof value === 'object' && value !== null && 'id' in value ? String((value as Row).id) : String(value)).join('\n');
    if (typeof current === 'object') return Object.entries(current as Row).map(([key, value]) => `${key} = ${String(value)}`).join('\n');
  }
  if (typeof current === 'object' && current !== null) return Array.isArray(current) ? current.map(String).join(', ') : '[Details available]';
  return String(current);
}

function parseFriendlyField(item: FormField, raw: string): unknown {
  const entries = raw.split(/\r?\n|,/).map((value) => value.trim()).filter(Boolean);
  if (item.name === 'items') {
    return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const match = line.match(/^(\d+)\s*(?:,|x)\s*(\d+)$/i);
      if (!match) throw new Error(`${item.label}: use one order item number and quantity per line, for example “14, 1”.`);
      return { order_item_id: Number(match[1]), quantity: Number(match[2]) };
    });
  }
  if (['address', 'settings', 'rules', 'applies_to'].includes(item.name)) {
    const values: Record<string, unknown> = {};
    for (const line of raw.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
      const separator = line.indexOf('=');
      if (separator < 1) throw new Error(`${item.label}: enter each detail as “name = value”, one per line.`);
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim();

      if (item.name === 'settings' && key === 'homepage_videos') {
        let videos: unknown;
        try {
          videos = JSON.parse(value);
        } catch {
          throw new Error('Homepage videos must be a JSON array of HTTPS video URLs.');
        }

        if (!Array.isArray(videos) || !videos.every((video) => typeof video === 'string')) {
          throw new Error('Homepage videos must be a JSON array of HTTPS video URLs.');
        }

        values[key] = videos;
      } else {
        values[key] = value;
      }
    }
    return values;
  }
  if (['ids', 'role_ids', 'category_ids', 'related_product_ids'].includes(item.name)) {
    return entries.map((entry) => {
      const id = Number(entry);
      if (!Number.isInteger(id) || id < 1) throw new Error(`${item.label}: enter whole numbers, one per line.`);
      return id;
    });
  }
  return entries;
}

function friendlyLabel(label: string): string {
  return label.replace(/\s*\(JSON(?:\s+[^)]*)?\)/gi, '').replace(/\s+/g, ' ').trim();
}

function friendlyHint(item: FormField): string | undefined {
  if (item.hint) return item.hint.startsWith('💬') ? item.hint : `💬 ${item.hint}`;
  if (item.kind === 'json') {
    if (item.name === 'items') return '💬 One order item per line: item number, quantity. Example: 14, 1.';
    if (['address', 'settings', 'rules', 'applies_to'].includes(item.name)) return '💬 Add one detail per line as “name = value”. No brackets or code needed.';
    if (['ids', 'role_ids', 'category_ids', 'related_product_ids'].includes(item.name)) return '💬 Enter one record number per line. Separate numbers with commas if that is easier.';
    return '💬 Enter one value per line, or separate values with commas. No brackets or code needed.';
  }
  if (item.kind === 'select') return '💬 Choose the option that best matches what you want to do.';
  if (item.kind === 'multiselect') return '💬 Select every permission this role should have. Search by permission name.';
  if (item.kind === 'money') return '💬 Enter the amount you see on the order; the currency is added for you.';
  if (item.kind === 'number') return '💬 Enter a number only; no currency symbol is needed.';
  if (item.kind === 'checkbox') return '💬 Turn this on only when the label matches what you want.';
  if (item.kind === 'email') return '💬 Enter the person’s email address so we know where to send this.';
  if (item.kind === 'textarea') return '💬 Write this in everyday language; keep it clear and helpful.';
  return '💬 Add a clear value. If customers can see it, use the words you want them to read.';
}

function optionLabel(value: string): string {
  const labels: Record<string, string> = {
    active: 'Active',
    archived: 'Archived',
    draft: 'Draft',
    scheduled: 'Scheduled',
    published: 'Published',
    suspended: 'Suspended',
    approved: 'Approved',
    rejected: 'Rejected',
    free_shipping: 'Free shipping',
    buy_x_get_y: 'Buy one, get one',
    adjustment: 'Stock adjustment',
    restock: 'Restock',
    correction: 'Stock correction',
    on_hold: 'On hold',
  };
  return labels[value] ?? value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function readableValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not set';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(readableValue).filter((part) => part !== 'Not set').join(', ') || 'Not set';
  if (typeof value === 'object') {
    return Object.entries(value as Row)
      .filter(([key]) => !['token', 'public_token'].includes(key))
      .map(([key, part]) => `${friendlyLabel(key.replace(/_/g, ' '))}: ${readableValue(part)}`)
      .join(' · ') || 'Not set';
  }
  return String(value);
}

function parseForm(fields: FormField[], values: Record<string, string>, moneyDecimals: number): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const item of fields) {
    const raw = values[item.name] ?? '';
    if (item.kind === 'checkbox') { result[item.name] = raw === 'true'; continue; }
    if (item.kind === 'multiselect') {
      let selected: unknown;
      try {
        selected = JSON.parse(raw || '[]');
      } catch {
        throw new Error(`${item.label} selection is invalid. Choose permissions from the list.`);
      }
      if (!Array.isArray(selected) || !selected.every((value) => typeof value === 'string')) {
        throw new Error(`${item.label} selection is invalid. Choose permissions from the list.`);
      }
      result[item.name] = selected;
      continue;
    }
    if (item.kind === 'map-address') {
      if (!raw.trim()) continue;
      let address: unknown;
      try {
        address = JSON.parse(raw);
      } catch {
        throw new Error(`${item.label} selection is invalid. Choose a location on the map.`);
      }
      if (!address || typeof address !== 'object' || Array.isArray(address)) {
        throw new Error(`${item.label} selection is invalid. Choose a location on the map.`);
      }
      result[item.name] = address;
      continue;
    }
    if (!raw.trim()) continue;
    if (item.kind === 'json') {
      result[item.name] = parseFriendlyField(item, raw);
    } else if (item.kind === 'money') {
      const amount = toMinor(raw, moneyDecimals);
      if (!Number.isFinite(amount) || amount < 0) throw new Error(`${item.label} must be a valid amount.`);
      result[item.name] = amount;
    } else if (item.kind === 'number') {
      const number = Number(raw);
      if (!Number.isFinite(number)) throw new Error(`${item.label} must be a valid number.`);
      result[item.name] = number;
    } else result[item.name] = raw.trim();
  }
  return result;
}

function cellValue(value: unknown, kind: ResourceConfig['columns'][number]['kind'], currency: string, format: (minor: number, currency?: string) => string) {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">Not set</span>;
  if (kind === 'status') return <StatusBadge value={String(value)} />;
  if (kind === 'money' && typeof value === 'number') return format(value, currency);
  if (kind === 'date') {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map((part) => typeof part === 'object' && part !== null ? Object.values(part as Row).filter((entry) => entry !== null && typeof entry !== 'object').join(' · ') : String(part)).join(', ');
  if (typeof value === 'object') return Object.entries(value as Row).map(([key, part]) => `${friendlyLabel(key.replace(/_/g, ' '))}: ${String(part)}`).join(' · ');
  return String(value);
}

function selectedValues(value: string): string[] {
  try {
    const selected: unknown = JSON.parse(value || '[]');
    return Array.isArray(selected) ? selected.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function addressObject(value: string): Row {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Row : {};
  } catch {
    return {};
  }
}

function coordinateValue(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : NaN;

  return Number.isFinite(parsed) ? parsed : null;
}

function mapAddressValue(value: string): MapAddress {
  const address = addressObject(value);
  const latitude = coordinateValue(address.latitude);
  const longitude = coordinateValue(address.longitude);

  return {
    line1: typeof address.line1 === 'string' ? address.line1 : '',
    city: typeof address.city === 'string' ? address.city : '',
    region: typeof address.region === 'string' ? address.region : null,
    postal_code: typeof address.postal_code === 'string' ? address.postal_code : null,
    country: typeof address.country === 'string' ? address.country : '',
    latitude: latitude !== null && latitude >= -90 && latitude <= 90 ? latitude : null,
    longitude: longitude !== null && longitude >= -180 && longitude <= 180 ? longitude : null,
  };
}

function PermissionMultiSelect({ groups, value, onChange, disabled }: { groups: Record<string, string[]>; value: string; onChange: (value: string) => void; disabled: boolean }) {
  const [search, setSearch] = useState('');
  const selected = selectedValues(value);
  const query = search.trim().toLowerCase();
  const visibleGroups = Object.entries(groups).map(([group, permissions]) => [
    group,
    permissions.filter((permission) => permission.toLowerCase().includes(query)),
  ] as const).filter(([, permissions]) => permissions.length > 0);

  return (
    <div className="space-y-2">
      <input className="input" type="search" aria-label="Search permissions" placeholder="Search permission names…" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-3">
        {visibleGroups.map(([group, permissions]) => (
          <fieldset key={group}>
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{friendlyLabel(group)}</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {permissions.map((permission) => (
                <label key={permission} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    aria-label={permission}
                    checked={selected.includes(permission)}
                    disabled={disabled}
                    onChange={() => onChange(JSON.stringify(selected.includes(permission) ? selected.filter((item) => item !== permission) : [...selected, permission]))}
                  />
                  <span>{permission}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {visibleGroups.length === 0 && <p className="text-sm text-slate-500">{query ? 'No permissions match that search.' : 'No permissions are available.'}</p>}
      </div>
      <p className="text-xs text-slate-500">{selected.length} selected</p>
    </div>
  );
}

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export default function AdminResources({ section }: { section: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { format, currency, store } = useStore();
  const items = resources[section] ?? [];
  const requestedKey = searchParams.get('resource') ?? (section === 'payments' && searchParams.get('view') === 'pending' ? 'pending-transfers' : section === 'content' && searchParams.get('tab') === 'reviews' ? 'reviews' : null);
  const active = items.find((item) => item.key === requestedKey) ?? items[0];
  const search = searchParams.get('q') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const filters = Object.fromEntries(Array.from(searchParams.entries()).filter(([key]) => !['page', 'q', 'resource', 'view', 'tab'].includes(key)));
  const [selected, setSelected] = useState<Row | null>(null);
  const [formMode, setFormMode] = useState<'create' | 'update' | 'action' | null>(null);
  const [activeAction, setActiveAction] = useState<RowAction | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<unknown>(null);
  const [localError, setLocalError] = useState('');
  const activeCurrency = typeof selected?.currency === 'string' ? selected.currency : currency;
  const moneyDecimals = store?.currencies.find((item) => item.code === activeCurrency)?.decimals ?? 2;
  const fields = formMode === 'create' ? (active?.createFields ?? []) : formMode === 'update' ? (active?.updateFields ?? []) : (activeAction?.fields ?? []);
  const listQuery = useMemo(() => ({ per_page: 20, page, ...(active?.query ?? {}), ...filters, ...(search ? { q: search } : {}) }), [active, page, search, searchParams.toString()]);
  const list = useQuery({ queryKey: ['admin-resource', active?.key, listQuery], enabled: !!active, queryFn: () => api<unknown>(active!.path, { auth: 'staff', query: listQuery }) });
  const permissionOptions = useQuery({
    queryKey: ['admin-permission-options'],
    enabled: section === 'team' && items.some((item) => item.key === 'roles'),
    queryFn: async () => (await api<{ data: Record<string, string[]> }>('admin/permissions', { auth: 'staff' })).data,
  });
  const rows = rowsFrom(list.data);
  const metadata = (list.data as Row | undefined)?.meta as Row | undefined;
  const totalPages = Math.max(1, Number(metadata?.last_page ?? metadata?.lastPage ?? 1));

  const openForm = (mode: 'create' | 'update' | 'action', row: Row | null, action?: RowAction) => {
    if (action?.method === 'GET') {
      setSelected(row);
      void api(action.path(row ?? {}), { auth: 'staff' }).then((result) => setSelected({ ...row, journey: result })).catch((error: unknown) => toast(errorMessage(error), 'error'));
      return;
    }
    if (action?.method === 'DELETE') {
      if (!window.confirm(`${action.label}? This change cannot be undone.`)) return;
      void runAction(action, row);
      return;
    }
    setSelected(row);
    setFormMode(mode);
    setActiveAction(action ?? null);
    setFormError(null);
    setLocalError('');
    const selectedFields = mode === 'create' ? active?.createFields ?? [] : mode === 'update' ? active?.updateFields ?? [] : action?.fields ?? [];
    const rowCurrency = typeof row?.currency === 'string' ? row.currency : currency;
    const rowDecimals = store?.currencies.find((item) => item.code === rowCurrency)?.decimals ?? 2;
    setValues(Object.fromEntries(selectedFields.map((item) => [item.name, inputValue(row, item, rowDecimals)])));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (!active || !formMode) throw new Error('Choose a resource and action.');
      const body = parseForm(fields, values, moneyDecimals);
      if (formMode === 'create') {
        if (!active.createPath) throw new Error('Creating this resource is not available.');
        return api(active.createPath, { auth: 'staff', method: active.createMethod ?? 'POST', body });
      }
      if (formMode === 'update') {
        if (!active.updatePath || !selected) throw new Error('Choose a record to update.');
        return api(active.updatePath(selected), { auth: 'staff', method: active.updateMethod ?? 'PUT', body });
      }
      if (!activeAction) throw new Error('Choose an action.');
      const result = await api(activeAction.path(selected ?? {}), { auth: 'staff', method: activeAction.method, ...(activeAction.method === 'GET' ? {} : { body: activeAction.body?.(selected ?? {}) ?? body }) });
      if (activeAction.label === 'Customer journey') setSelected({ ...selected, journey: result });
      return result;
    },
    onSuccess: () => {
      toast(formMode === 'action' ? activeAction?.success ?? 'Action complete.' : formMode === 'create' ? `${active?.label} created.` : `${active?.label} updated.`);
      if (active) void queryClient.invalidateQueries({ queryKey: ['admin-resource', active.key] });
      setFormMode(null);
      setActiveAction(null);
      setFormError(null);
      setLocalError('');
    },
    onError: (error) => { setFormError(error); toast(errorMessage(error), 'error'); },
  });

  const runAction = async (action: RowAction, row: Row | null) => {
    try {
      await api(action.path(row ?? {}), { auth: 'staff', method: action.method, ...(action.method === 'GET' ? {} : { body: action.body?.(row ?? {}) ?? {} }) });
      toast(action.success);
      if (active) void queryClient.invalidateQueries({ queryKey: ['admin-resource', active.key] });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const remove = useMutation({
    mutationFn: (row: Row) => api(active!.deletePath!(row), { auth: 'staff', method: 'DELETE' }),
    onSuccess: () => { toast(`${active?.label} deleted.`); if (active) void queryClient.invalidateQueries({ queryKey: ['admin-resource', active.key] }); setSelected(null); },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  const exportRows = async () => {
    if (!active?.downloadPath) return;
    try {
      const blob = await download(active.downloadPath, { auth: 'staff' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${active.key}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast(errorMessage(error), 'error'); }
  };

  if (!active) return <Empty title="This admin section is not available." />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setLocalError('');
    try {
      parseForm(fields, values, moneyDecimals);
      mutation.mutate();
    } catch (error) {
      setLocalError(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">{sectionTitles[section] ?? 'Store management'}</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{active.label}</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">{active.description}</p></div><div className="flex flex-wrap gap-2">{active.downloadPath && <button className="btn btn-outline rounded-xl" onClick={() => void exportRows()}>Export CSV</button>}{active.createPath && <button className="btn btn-primary rounded-xl" onClick={() => openForm('create', null)}>{active.key === 'settings' ? 'Save store settings' : `Add ${active.label.replace(/s$/, '')}`}</button>}</div></header>

      {items.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1">{items.map((item) => <button key={item.key} onClick={() => { setSelected(null); setFormMode(null); setSearchParams(item.key === items[0].key ? {} : { resource: item.key }); }} className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold ${item.key === active.key ? 'bg-[#173c46] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{item.label}</button>)}</div>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5">
          <label className="w-full max-w-sm"><span className="sr-only">Search {active.label}</span><input className="input bg-slate-50" value={search} onChange={(event) => { const next = new URLSearchParams(searchParams); if (event.target.value) next.set('q', event.target.value); else next.delete('q'); next.delete('page'); setSearchParams(next); }} placeholder={`Search ${active.label.toLowerCase()}…`} /></label>
          <div className="flex items-center gap-2 text-xs text-slate-500"><span>{metadata?.total !== undefined ? `${Number(metadata.total).toLocaleString()} records` : `${rows.length} records`}</span><button className="rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50" onClick={() => void list.refetch()}>Refresh</button></div>
        </div>
        {list.isLoading ? <PageLoader /> : list.isError ? <div className="p-5"><ErrorBox error={list.error} retry={() => void list.refetch()} /></div> : rows.length === 0 ? <Empty title={`No ${active.label.toLowerCase()} found.`}><span>Try changing your search or create a new record.</span></Empty> : <div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr>{active.columns.map((column) => <th key={column.key} className="px-4 py-3.5">{column.label}</th>)}<th className="px-4 py-3.5 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={idOf(row, active.idKey) || index} className={`align-middle ${selected === row ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}`} onClick={() => setSelected(selected === row ? null : row)}>{active.columns.map((column) => <td key={column.key} className="max-w-64 px-4 py-3.5 text-slate-700">{column.key === 'image' && safeImageUrl(row[column.key]) ? <img src={safeImageUrl(row[column.key]) ?? undefined} alt="" className="h-10 w-10 rounded-lg bg-slate-100 object-cover" /> : cellValue(row[column.key], column.kind, currency, format)}</td>)}<td className="px-4 py-3.5 text-right" onClick={(event) => event.stopPropagation()}><div className="flex justify-end gap-2">{active.actions?.map((action) => <button key={action.label} onClick={() => openForm('action', row, action)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${action.danger ? 'text-rose-700 hover:bg-rose-50' : 'text-emerald-800 hover:bg-emerald-50'}`}>{action.label}</button>)}{active.updatePath && <button onClick={() => openForm('update', row)} className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100">Edit</button>}{active.deletePath && <button onClick={() => window.confirm(`Delete this ${active.label.toLowerCase().replace(/s$/, '')}?`) && remove.mutate(row)} className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50">Delete</button>}</div></td></tr>)}</tbody></table></div>}
        {totalPages > 1 && <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs"><span className="text-slate-500">Page {page} of {totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40" onClick={() => setSearchParams((current) => { current.set('page', String(page - 1)); return current; })}>Previous</button><button disabled={page >= totalPages} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40" onClick={() => setSearchParams((current) => { current.set('page', String(page + 1)); return current; })}>Next</button></div></div>}
      </section>

      {selected && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Record details</h2><button className="text-xs text-slate-500 hover:text-slate-900" onClick={() => setSelected(null)}>Close</button></div><dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(selected).filter(([key, value]) => key !== 'id' && value !== null && value !== '' && key !== 'token').map(([key, value]) => <div key={key} className="min-w-0 rounded-xl bg-slate-50 p-3"><dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{friendlyLabel(key.replace(/_/g, ' '))}</dt><dd className="mt-1 break-words text-sm text-slate-800">{readableValue(value)}</dd></div>)}</dl></section>}

      {formMode && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormMode(null); }}><form onSubmit={submit} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">{formMode === 'action' ? 'API action' : formMode === 'create' ? 'New record' : 'Edit record'}</p><h2 className="mt-1 text-xl font-bold">{activeAction?.label ?? active.label}</h2></div><button type="button" onClick={() => setFormMode(null)} aria-label="Close form" className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100">×</button></div>
          <div className="grid gap-4 sm:grid-cols-2">{fields.map((item) => {
            const error = formError instanceof ApiError ? formError.field(item.name) : undefined;
            const current = values[item.name] ?? '';
            const change = (value: string) => setValues((existing) => ({ ...existing, [item.name]: value }));
            const options = item.kind === 'select' && active ? choicesFor(item, active.key, selected, activeAction?.label) : [];
            const label = item.kind === 'money' ? `${friendlyLabel(item.label)} (${activeCurrency})` : friendlyLabel(item.label);
            const isWide = item.kind === 'textarea' || item.kind === 'json' || item.kind === 'multiselect' || item.kind === 'map-address';
            return (
              <div key={item.name} className={isWide ? 'sm:col-span-2' : ''}>
                <Field label={label} error={error}>
                  {item.kind === 'textarea' || item.kind === 'json' ? (
                    <textarea className="input min-h-24" required={item.required} value={current} placeholder={item.placeholder ?? (item.kind === 'json' ? 'Enter one value per line…' : '')} onChange={(event) => change(event.target.value)} />
                  ) : item.kind === 'multiselect' ? (
                    <PermissionMultiSelect groups={permissionOptions.data ?? {}} value={current} onChange={change} disabled={permissionOptions.isLoading || permissionOptions.isError} />
                  ) : item.kind === 'map-address' ? (
                    <MapAddressSelector value={mapAddressValue(current)} onChange={(address) => change(JSON.stringify({ ...addressObject(current), ...address }))} />
                  ) : item.kind === 'checkbox' ? (
                    <span className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={current === 'true'} onChange={(event) => change(String(event.target.checked))} /> Enabled</span>
                  ) : item.kind === 'select' ? (
                    <select className="input" required={item.required} disabled={options.length === 0} value={current} onChange={(event) => change(event.target.value)}><option value="">Select…</option>{options.map((option) => <option key={option} value={option}>{optionLabel(option)}</option>)}</select>
                  ) : (
                    <input className="input" type={item.kind === 'money' ? 'number' : item.kind ?? 'text'} min={item.kind === 'money' ? 0 : undefined} step={item.kind === 'money' ? 1 / 10 ** moneyDecimals : undefined} required={item.required} value={current} onChange={(event) => change(event.target.value)} placeholder={item.placeholder} />
                  )}
                </Field>
                {item.kind === 'multiselect' && permissionOptions.isError && <p role="alert" className="mt-1 text-xs text-rose-700">Could not load permissions. Refresh this page and try again.</p>}
                {friendlyHint(item) && <p className="mt-1 text-[11px] text-slate-500">{friendlyHint(item)}</p>}
              </div>
            );
          })}</div>
          {localError && <p role="alert" className="text-sm text-rose-700">{localError}</p>}
          {formError instanceof ApiError && formError.message && !formError.errors && <p role="alert" className="text-sm text-rose-700">{formError.message}</p>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" className="btn btn-outline rounded-xl" onClick={() => setFormMode(null)}>Cancel</button><button type="submit" className={`btn rounded-xl ${activeAction?.danger ? 'bg-rose-700 text-white hover:bg-rose-800' : 'btn-primary'}`} disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save changes'}</button></div>
        </form></div>}
    </div>
  );
}
