import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Empty, ErrorBox, Field, PageLoader, StatusBadge } from '@/components/ui';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api, errorMessage } from '@/lib/api';
import { toMajor, toMinor } from '@/lib/money';

type OptionInput = { name: string; values: string };
type VariantInput = {
  sku: string;
  option_values: Record<string, string>;
  price: string;
  sale_price: string;
  stock: string;
  is_active: boolean;
};
interface ProductImage {
  id: number;
  url: string;
  alt: string | null;
}
interface AdminVariant {
  id: number;
  sku: string;
  title: string;
  option_values: Record<string, string>;
  price: number | null;
  sale_price: number | null;
  on_hand: number;
  is_active: boolean;
}
interface AdminProduct {
  id: number;
  name: string;
  sku: string | null;
  status: 'draft' | 'active' | 'archived';
  currency: string;
  base_price: number;
  sale_price: number | null;
  short_description: string | null;
  description: string | null;
  is_featured: boolean;
  requires_shipping: boolean;
  options?: { name: string; values: { value: string }[] }[];
  variants?: AdminVariant[];
  images?: ProductImage[];
  variants_count?: number;
  image?: string | null;
}
interface ProductListResponse {
  data: AdminProduct[];
  meta?: { total?: number; current_page?: number; last_page?: number };
}
interface ProductResponse { data: AdminProduct }
interface GeneratedVariant { sku: string; option_values: Record<string, string> }
interface GenerateResponse { data: GeneratedVariant[]; count: number }
interface SaveInput {
  id: number | null;
  body: Record<string, unknown>;
  files: File[];
  imageUrls: string[];
  imageAlt: string;
}
interface SaveResult {
  product: AdminProduct;
  imageError: unknown;
}

const emptyVariant = (sku = ''): VariantInput => ({
  sku,
  option_values: {},
  price: '',
  sale_price: '',
  stock: '0',
  is_active: true,
});
const statusLabel: Record<AdminProduct['status'], string> = {
  draft: 'Draft',
  active: 'On sale',
  archived: 'Archived',
};

function optionValues(values: string): string[] {
  return values.split(/[,\n]/).map((value) => value.trim()).filter(Boolean);
}

function urlsFromText(value: string): string[] {
  return value.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
}

function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export default function AdminProducts() {
  const { store, format } = useStore();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') ?? '';
  const statusFilter = searchParams.get('status') ?? '';
  const currency = store?.base_currency ?? 'NGN';
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [productName, setProductName] = useState('');
  const [productSku, setProductSku] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('');
  const [productCurrency, setProductCurrency] = useState(currency);
  const [basePrice, setBasePrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [productStatus, setProductStatus] = useState<AdminProduct['status']>('draft');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [requiresShipping, setRequiresShipping] = useState(true);
  const [options, setOptions] = useState<OptionInput[]>([]);
  const [variants, setVariants] = useState<VariantInput[]>([emptyVariant()]);
  const [variantsNeedRefresh, setVariantsNeedRefresh] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageUrls, setImageUrls] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [formError, setFormError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const hydratedId = useRef<number | null>(null);
  const decimals = store?.currencies.find((item) => item.code === productCurrency)?.decimals ?? 2;

  const list = useQuery({
    queryKey: ['admin-products', search, statusFilter],
    queryFn: () => api<ProductListResponse>('admin/products', {
      auth: 'staff',
      query: { per_page: 30, ...(search ? { q: search } : {}), ...(statusFilter ? { status: statusFilter } : {}) },
    }),
  });
  const detail = useQuery({
    queryKey: ['admin-product', editingId],
    enabled: editingId !== null,
    queryFn: () => api<ProductResponse>(`admin/products/${editingId}`, { auth: 'staff' }),
  });
  const products = list.data?.data ?? [];
  const currencies = store?.currencies ?? [];
  const imageUrlsToAdd = useMemo(() => urlsFromText(imageUrls), [imageUrls]);

  const resetForm = () => {
    setEditingId(null);
    setProductName('');
    setProductSku('');
    setSkuPrefix('');
    setProductCurrency(currency);
    setBasePrice('');
    setSalePrice('');
    setProductStatus('draft');
    setShortDescription('');
    setDescription('');
    setFeatured(false);
    setRequiresShipping(true);
    setOptions([]);
    setVariants([emptyVariant()]);
    setVariantsNeedRefresh(false);
    setImageFiles([]);
    setImageUrls('');
    setImageAlt('');
    setFormError('');
    hydratedId.current = null;
    if (fileInput.current) fileInput.current.value = '';
  };

  const hydrateForm = (product: AdminProduct) => {
    const productDecimals = store?.currencies.find((item) => item.code === product.currency)?.decimals ?? 2;
    setProductName(product.name);
    setProductSku(product.sku ?? '');
    setSkuPrefix(product.sku ?? product.variants?.[0]?.sku ?? '');
    setProductCurrency(product.currency);
    setBasePrice(toMajor(product.base_price, productDecimals));
    setSalePrice(product.sale_price === null ? '' : toMajor(product.sale_price, productDecimals));
    setProductStatus(product.status);
    setShortDescription(product.short_description ?? '');
    setDescription(product.description ?? '');
    setFeatured(product.is_featured ?? false);
    setRequiresShipping(product.requires_shipping ?? true);
    setOptions((product.options ?? []).map((option) => ({
      name: option.name,
      values: option.values.map((value) => value.value).join(', '),
    })));
    setVariants((product.variants ?? []).map((variant) => ({
      sku: variant.sku,
      option_values: variant.option_values ?? {},
      price: variant.price === null ? '' : toMajor(variant.price, productDecimals),
      sale_price: variant.sale_price === null ? '' : toMajor(variant.sale_price, productDecimals),
      stock: String(variant.on_hand ?? 0),
      is_active: variant.is_active,
    })));
    setVariantsNeedRefresh(false);
    setImageFiles([]);
    setImageUrls('');
    setImageAlt('');
    setFormError('');
  };

  useEffect(() => {
    const product = detail.data?.data;
    if (product && product.id === editingId && hydratedId.current !== product.id) {
      hydrateForm(product);
      hydratedId.current = product.id;
    }
  }, [detail.data, editingId]);

  const generate = useMutation({
    mutationFn: (payload: { sku_prefix: string; options: { name: string; values: string[] }[] }) =>
      api<GenerateResponse>('admin/products/generate-variants', { auth: 'staff', method: 'POST', body: payload }),
    onSuccess: (result) => {
      setVariants(result.data.map((variant) => ({ ...emptyVariant(), ...variant })));
      setVariantsNeedRefresh(false);
      setFormError('');
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const save = useMutation<SaveResult, unknown, SaveInput>({
    mutationFn: async ({ id, body, files, imageUrls: urls, imageAlt: alt }) => {
      const response = await api<ProductResponse>(id ? `admin/products/${id}` : 'admin/products', {
        auth: 'staff',
        method: id ? 'PUT' : 'POST',
        body,
      });
      if (!files.length && !urls.length) return { product: response.data, imageError: null };

      const form = new FormData();
      files.forEach((file) => form.append('images[]', file));
      urls.forEach((url) => form.append('image_urls[]', url));
      if (alt.trim()) form.append('alt', alt.trim());
      try {
        await api(`admin/products/${response.data.id}/images`, { auth: 'staff', method: 'POST', form });
        return { product: response.data, imageError: null };
      } catch (imageError) {
        return { product: response.data, imageError };
      }
    },
    onSuccess: ({ product, imageError }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-product', product.id] });
      if (imageError) {
        setEditingId(product.id);
        hydratedId.current = product.id;
        setFormError(`The product was saved, but its images were not added. ${errorMessage(imageError)} You can retry without losing your product details.`);
        toast('Product saved; image upload needs attention.', 'error');
        return;
      }
      toast(editingId ? 'Product changes saved.' : 'Product added to your catalog.');
      setFormOpen(false);
      resetForm();
    },
    onError: (error) => {
      setFormError(errorMessage(error));
      toast(errorMessage(error), 'error');
    },
  });

  const archive = useMutation({
    mutationFn: (product: AdminProduct) => api(`admin/products/${product.id}`, { auth: 'staff', method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      toast('Product archived.');
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  const removeImage = useMutation({
    mutationFn: ({ productId, imageId }: { productId: number; imageId: number }) =>
      api(`admin/products/${productId}/images/${imageId}`, { auth: 'staff', method: 'DELETE' }),
    onSuccess: (_, { productId }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-product', productId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      toast('Product photo removed.');
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  const openNewProduct = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditProduct = (product: AdminProduct) => {
    resetForm();
    setEditingId(product.id);
    setFormOpen(true);
  };

  const setOption = (index: number, key: keyof OptionInput, value: string) => {
    setOptions((current) => current.map((option, optionIndex) => optionIndex === index ? { ...option, [key]: value } : option));
    setVariantsNeedRefresh(true);
    setVariants([]);
  };

  const addOption = () => {
    setOptions((current) => [...current, { name: '', values: '' }]);
    setVariantsNeedRefresh(true);
    setVariants([]);
  };

  const removeOption = (index: number) => {
    const remaining = options.filter((_, optionIndex) => optionIndex !== index);
    setOptions(remaining);
    setVariants(remaining.length ? [] : [emptyVariant(skuPrefix)]);
    setVariantsNeedRefresh(remaining.length > 0);
  };

  const updateVariant = (index: number, key: keyof VariantInput, value: string | boolean) => {
    setVariants((current) => current.map((variant, variantIndex) => variantIndex === index ? { ...variant, [key]: value } : variant));
  };

  const requestGeneratedVariants = () => {
    const normalized = options.map((option) => ({ name: option.name.trim(), values: optionValues(option.values) }));
    if (!skuPrefix.trim()) {
      setFormError('Add a stock code prefix first so each variation gets its own stock code.');
      return;
    }
    if (normalized.length < 1 || normalized.length > 3 || normalized.some((option) => !option.name || option.values.length === 0)) {
      setFormError('Give every option a name and at least one choice before building variations.');
      return;
    }
    setFormError('');
    generate.mutate({ sku_prefix: skuPrefix.trim(), options: normalized });
  };

  const submitProduct = (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const normalizedOptions = options.map((option) => ({ name: option.name.trim(), values: optionValues(option.values) }));
    if (normalizedOptions.length > 0 && (variantsNeedRefresh || variants.length === 0)) {
      setFormError('Build your variations again after changing the option names or choices.');
      return;
    }
    if (normalizedOptions.some((option) => !option.name || option.values.length === 0)) {
      setFormError('Each option needs a name and at least one choice.');
      return;
    }
    if (!basePrice.trim() || !Number.isFinite(Number(basePrice)) || Number(basePrice) < 0) {
      setFormError('Enter a valid product price.');
      return;
    }
    if (salePrice.trim() && (!Number.isFinite(Number(salePrice)) || Number(salePrice) < 0 || Number(salePrice) >= Number(basePrice))) {
      setFormError('The sale price must be below the regular product price.');
      return;
    }
    if (variants.some((variant) => !variant.sku.trim() || !/^\d+$/.test(variant.stock))) {
      setFormError('Every variation needs a stock code and a whole-number stock quantity.');
      return;
    }
    if (variants.some((variant) => {
      const regular = variant.price.trim() ? Number(variant.price) : Number(basePrice);
      return (variant.price.trim() && (!Number.isFinite(regular) || regular < 0))
        || (variant.sale_price.trim() && (!Number.isFinite(Number(variant.sale_price)) || Number(variant.sale_price) < 0 || Number(variant.sale_price) >= regular));
    })) {
      setFormError('Check each variation price: sale prices must be below its regular price.');
      return;
    }
    if (imageFiles.length + imageUrlsToAdd.length > 10) {
      setFormError('Add no more than 10 images at a time.');
      return;
    }

    const body: Record<string, unknown> = {
      name: productName.trim(),
      currency: productCurrency,
      base_price: toMinor(basePrice, decimals),
      status: productStatus,
      is_featured: featured,
      requires_shipping: requiresShipping,
      options: normalizedOptions,
      variants: variants.map((variant) => ({
        sku: variant.sku.trim(),
        option_values: variant.option_values,
        ...(variant.price.trim() ? { price: toMinor(variant.price, decimals) } : {}),
        ...(variant.sale_price.trim() ? { sale_price: toMinor(variant.sale_price, decimals) } : {}),
        stock: Number(variant.stock),
        is_active: variant.is_active,
      })),
      ...(productSku.trim() ? { sku: productSku.trim() } : {}),
      ...(salePrice.trim() ? { sale_price: toMinor(salePrice, decimals) } : {}),
      ...(shortDescription.trim() ? { short_description: shortDescription.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
    };
    save.mutate({
      id: editingId,
      body,
      files: imageFiles,
      imageUrls: imageUrlsToAdd,
      imageAlt,
    });
  };

  const resultRows = useMemo(() => products, [products]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-indigo-700">Catalog</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Products</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Add products, set clear stock options, and choose how product photos are added.</p>
        </div>
        <button className="btn rounded-xl bg-indigo-700 text-white hover:bg-indigo-800" onClick={openNewProduct}>Add a product</button>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 sm:px-5">
          <label className="w-full max-w-sm">
            <span className="sr-only">Search products</span>
            <input className="input bg-slate-50" value={search} onChange={(event) => {
              const next = new URLSearchParams(searchParams);
              if (event.target.value) next.set('q', event.target.value); else next.delete('q');
              setSearchParams(next);
            }} placeholder="Search products by name or stock code…" />
          </label>
          <label>
            <span className="sr-only">Filter products by status</span>
            <select className="input !w-auto" value={statusFilter} onChange={(event) => {
              const next = new URLSearchParams(searchParams);
              if (event.target.value) next.set('status', event.target.value); else next.delete('status');
              setSearchParams(next);
            }}>
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">On sale</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <span className="ml-auto text-xs text-slate-500">{list.data?.meta?.total ?? resultRows.length} products</span>
        </div>
        {list.isLoading ? <PageLoader />
          : list.isError ? <div className="p-5"><ErrorBox error={list.error} retry={() => void list.refetch()} /></div>
            : resultRows.length === 0 ? <Empty title="No products found"><span>Try another search, or add your first product.</span></Empty>
              : <div className="overflow-x-auto">
                <table className="w-full min-w-[690px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3.5">Product</th><th className="px-4 py-3.5">Stock code</th><th className="px-4 py-3.5">Status</th><th className="px-4 py-3.5">Price</th><th className="px-4 py-3.5">Options</th><th className="px-4 py-3.5 text-right">Actions</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{resultRows.map((product) => (
                    <tr key={product.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5"><div className="flex items-center gap-3">{safeImageUrl(product.image) ? <img src={safeImageUrl(product.image) ?? undefined} alt="" referrerPolicy="no-referrer" className="h-11 w-11 rounded-lg bg-slate-100 object-cover" /> : <span className="grid h-11 w-11 place-items-center rounded-lg bg-indigo-50 text-sm font-bold text-indigo-700">{product.name.slice(0, 1).toUpperCase()}</span>}<span className="font-semibold text-slate-900">{product.name}</span></div></td>
                      <td className="px-4 py-3.5 text-slate-600">{product.sku || '—'}</td>
                      <td className="px-4 py-3.5"><span title={statusLabel[product.status]}><StatusBadge value={product.status} /></span></td>
                      <td className="px-4 py-3.5 text-slate-700">{format(product.base_price, product.currency)}</td>
                      <td className="px-4 py-3.5 text-slate-600">{product.variants_count ?? 1}</td>
                      <td className="px-4 py-3.5 text-right"><div className="flex justify-end gap-2"><button className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50" onClick={() => openEditProduct(product)}>Edit</button>{product.status !== 'archived' && <button className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50" onClick={() => window.confirm(`Archive “${product.name}”? It will no longer be available for purchase.`) && archive.mutate(product)}>Archive</button>}</div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>}
      </section>

      {formOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !save.isPending) { setFormOpen(false); resetForm(); } }}>
        <form onSubmit={submitProduct} className="max-h-[94vh] w-full max-w-4xl space-y-6 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{editingId ? 'Edit catalog item' : 'New catalog item'}</p><h2 className="mt-1 text-xl font-bold">{editingId ? productName || 'Product details' : 'Add a product'}</h2><p className="mt-1 text-sm text-slate-500">💬 No code or special formatting needed—just fill in the details your customers should see.</p></div>
            <button type="button" onClick={() => { setFormOpen(false); resetForm(); }} aria-label="Close product form" className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100">×</button>
          </div>

          {editingId !== null && detail.isLoading && !hydratedId.current ? <PageLoader /> : <>
            <section className="space-y-4">
              <h3 className="font-semibold">Product details</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product name" error={(save.error instanceof ApiError && save.error.field('name')) || undefined}><input className="input" required maxLength={255} value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="Classic crew-neck tee" /></Field>
                <Field label="Product stock code"><input className="input" value={productSku} onChange={(event) => setProductSku(event.target.value)} placeholder="TEE-CLASSIC" /><p className="mt-1 text-xs text-slate-500">💬 Optional label for the whole product; each size or color also gets its own code below.</p></Field>
                <Field label="Currency"><select className="input" value={productCurrency} onChange={(event) => setProductCurrency(event.target.value)}>{currencies.length ? currencies.map((item) => <option key={item.code} value={item.code}>{item.code} — {item.name}</option>) : <option value={currency}>{currency}</option>}</select></Field>
                <Field label={`Price (${productCurrency})`} error={(save.error instanceof ApiError && save.error.field('base_price')) || undefined}><input className="input" type="number" step={1 / 10 ** decimals} min="0" required value={basePrice} onChange={(event) => setBasePrice(event.target.value)} placeholder={decimals ? 'e.g. 12500.00' : 'e.g. 12500'} /><p className="mt-1 text-xs text-slate-500">💬 Enter the amount customers pay, not a smaller-unit value.</p></Field>
                <Field label={`Sale price (${productCurrency})`}><input className="input" type="number" step={1 / 10 ** decimals} min="0" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} placeholder="Leave blank when there is no sale" /></Field>
                <Field label="Availability"><select className="input" value={productStatus} onChange={(event) => setProductStatus(event.target.value as AdminProduct['status'])}><option value="draft">Draft — not visible in the shop</option><option value="active">On sale — customers can buy it</option><option value="archived">Archived — unavailable for purchase</option></select></Field>
                <div className="sm:col-span-2"><Field label="Short description"><textarea className="input min-h-20" maxLength={500} value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} placeholder="A brief line that helps shoppers understand the product." /></Field></div>
                <div className="sm:col-span-2"><Field label="Full product description"><textarea className="input min-h-28" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Tell customers about the fit, fabric, care instructions, or anything else useful." /></Field></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} /> Highlight this product in the shop</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={requiresShipping} onChange={(event) => setRequiresShipping(event.target.checked)} /> This product needs delivery</label>
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-100 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">Sizes, colors, and other options</h3><p className="mt-1 text-xs text-slate-500">💬 Add up to three options, like Size and Color. We’ll make one stock row for every combination.</p></div><button type="button" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50" disabled={options.length >= 3} onClick={addOption}>Add an option</button></div>
              {options.map((option, index) => <div key={index} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-[1fr_2fr_auto]">
                <Field label={`Option ${index + 1} name`}><input className="input bg-white" value={option.name} onChange={(event) => setOption(index, 'name', event.target.value)} placeholder="Size" /></Field>
                <Field label="Choices"><input className="input bg-white" value={option.values} onChange={(event) => setOption(index, 'values', event.target.value)} placeholder="Small, Medium, Large" /><p className="mt-1 text-[11px] text-slate-500">Separate each choice with a comma. Example: Small, Medium, Large.</p></Field>
                <button type="button" className="self-end rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50" onClick={() => removeOption(index)}>Remove</button>
              </div>)}
              {options.length > 0 && <div className="flex flex-wrap items-end gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                <Field label="Stock code prefix"><input className="input bg-white" value={skuPrefix} onChange={(event) => setSkuPrefix(event.target.value)} placeholder="TEE" /></Field>
                <button type="button" className="btn rounded-xl bg-indigo-700 text-white hover:bg-indigo-800" onClick={requestGeneratedVariants} disabled={generate.isPending}>{generate.isPending ? 'Building options…' : 'Build variations'}</button>
                <p className="basis-full text-xs text-indigo-900">💬 For example, “TEE” creates stock codes like TEE-SMALL-BLACK. You can edit each code before saving.</p>
              </div>}
              {variantsNeedRefresh && options.length > 0 && <p role="status" className="text-sm text-amber-800">You changed the options. Build variations again before saving.</p>}
              {variants.length > 0 && <div className="space-y-3">
                <h4 className="text-sm font-semibold">{options.length ? 'Variation stock and prices' : 'Stock and price'}</h4>
                {variants.map((variant, index) => <div key={`${index}-${Object.values(variant.option_values).join('-')}`} className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{options.length ? Object.values(variant.option_values).join(' / ') : 'Default option'}</p><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={variant.is_active} onChange={(event) => updateVariant(index, 'is_active', event.target.checked)} /> Available for sale</label></div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Variation stock code"><input className="input" required value={variant.sku} onChange={(event) => updateVariant(index, 'sku', event.target.value)} placeholder="TEE-SMALL" /></Field>
                    <Field label={`Price override (${productCurrency})`}><input className="input" type="number" min="0" step={1 / 10 ** decimals} value={variant.price} onChange={(event) => updateVariant(index, 'price', event.target.value)} placeholder="Use product price" /></Field>
                    <Field label={`Sale price (${productCurrency})`}><input className="input" type="number" min="0" step={1 / 10 ** decimals} value={variant.sale_price} onChange={(event) => updateVariant(index, 'sale_price', event.target.value)} placeholder="No sale" /></Field>
                    <Field label="Units in stock"><input className="input" type="number" min="0" step="1" required value={variant.stock} onChange={(event) => updateVariant(index, 'stock', event.target.value)} /></Field>
                  </div>
                </div>)}
              </div>}
            </section>

            <section className="space-y-4 border-t border-slate-100 pt-5">
              <div><h3 className="font-semibold">Product photos</h3><p className="mt-1 text-xs text-slate-500">💬 Upload pictures from your device, paste secure image links, or use both. Up to 10 photos per save; JPG, PNG, WebP, or GIF files up to 5 MB each.</p></div>
              {editingId !== null && detail.data?.data.images?.length ? <div className="flex flex-wrap gap-3">{detail.data.data.images.map((image, index) => safeImageUrl(image.url) && <div key={image.id} className="relative"><img src={safeImageUrl(image.url) ?? undefined} alt={image.alt ?? ''} referrerPolicy="no-referrer" className="h-20 w-20 rounded-lg border border-slate-200 object-contain p-1" /><button type="button" aria-label={`Remove product photo ${index + 1}`} disabled={removeImage.isPending} onClick={() => window.confirm('Remove this product photo?') && removeImage.mutate({ productId: editingId, imageId: image.id })} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-rose-700 text-sm font-bold text-white shadow hover:bg-rose-800 disabled:opacity-50">×</button></div>)}</div> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Choose photos to upload"><input ref={fileInput} className="input h-auto py-2" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(event) => setImageFiles(Array.from(event.target.files ?? []))} /><p className="mt-1 text-xs text-slate-500">{imageFiles.length ? `${imageFiles.length} photo${imageFiles.length === 1 ? '' : 's'} selected` : 'Select one or more photos from your device.'}</p></Field>
                <Field label="Or paste photo links"><textarea className="input min-h-20" value={imageUrls} onChange={(event) => setImageUrls(event.target.value)} placeholder={'https://example.com/photo-1.jpg\nhttps://example.com/photo-2.jpg'} /><p className="mt-1 text-xs text-slate-500">Use one HTTPS image link per line.</p></Field>
                <Field label="Photo description (optional)"><input className="input" maxLength={255} value={imageAlt} onChange={(event) => setImageAlt(event.target.value)} placeholder="Front view of the navy tee" /></Field>
                <p className="self-end text-xs text-slate-500">{imageFiles.length + imageUrlsToAdd.length} of 10 photos selected for this save.</p>
              </div>
            </section>
          </>}

          {formError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
          {detail.isError && <div><ErrorBox error={detail.error} retry={() => void detail.refetch()} /></div>}
          <footer className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn btn-outline rounded-xl" onClick={() => { setFormOpen(false); resetForm(); }} disabled={save.isPending}>Cancel</button>
            <button type="submit" className="btn rounded-xl bg-indigo-700 text-white hover:bg-indigo-800" disabled={save.isPending || generate.isPending || (editingId !== null && detail.isLoading && !hydratedId.current) || (editingId !== null && detail.isError)}>{save.isPending ? 'Saving…' : editingId ? 'Save product' : 'Add product'}</button>
          </footer>
        </form>
      </div>}
    </div>
  );
}
