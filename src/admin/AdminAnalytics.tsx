import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ApiError, api, download, errorMessage } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ErrorBox, PageLoader } from '@/components/ui';
import { useToast } from '@/context/ToastContext';

type JsonRecord = Record<string, unknown>;
type Period = { from: string; to: string; compare: string; group: string };
const staff = { auth: 'staff' as const };

const reports = [
  { slug: 'sales', title: 'Sales', path: 'sales', description: 'Sales trends, order totals and period comparisons.' },
  { slug: 'breakdown', title: 'Sales breakdown', path: 'sales/breakdown', description: 'Compare sales by product, category, country, payment method, currency or channel.' },
  { slug: 'products', title: 'Product performance', path: 'products', description: 'Best sellers, product engagement and stock risk.' },
  { slug: 'customers', title: 'Customer insights', path: 'customers', description: 'New and returning customers, segments and cohorts.' },
  { slug: 'traffic', title: 'Traffic & acquisition', path: 'traffic', description: 'Traffic sources, devices, campaigns and landing pages.' },
  { slug: 'funnel', title: 'Conversion funnel', path: 'funnel', description: 'Conversion by checkout stage and funnel drop-off.' },
  { slug: 'payments', title: 'Payments', path: 'payments', description: 'Payment method success rates, refunds and verification speed.' },
  { slug: 'shipping', title: 'Shipping', path: 'shipping', description: 'Delivery times, shipping charges and shipping margin.' },
  { slug: 'support', title: 'Support', path: 'support', description: 'Conversation volumes and response times.' },
  { slug: 'marketing', title: 'Marketing', path: 'marketing', description: 'Discount performance and blog-attributed sales.' },
  { slug: 'definitions', title: 'Metric definitions', path: 'definitions', description: 'How each analytics metric is calculated.' },
  { slug: 'customer-journey', title: 'Customer journey', path: '', description: 'A permission-gated timeline of an individual customer’s activity.' },
];

const initialPeriod = (): Period => {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 29);
  const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { from: iso(from), to: iso(to), compare: 'previous_period', group: 'day' };
};

function labelOf(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function display(value: unknown, key: string, format: (minor: number, currency?: string) => string): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (/pct|percent|rate_pct|conversion_rate/i.test(key)) return `${value}%`;
    if (/(gross|net|revenue|amount|refund|discount|shipping|aov|ltv|profit|cost|price|sales|value)$/i.test(key)) return format(value);
    return value.toLocaleString();
  }
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => typeof part === 'object' && part !== null ? JSON.stringify(part) : String(part)).join(', ');
  return JSON.stringify(value);
}

function DataTable({ rows, currency, format }: { rows: JsonRecord[]; currency: string; format: (minor: number, currency?: string) => string }) {
  const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  return <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr>{keys.map((key) => <th key={key} className="px-4 py-3">{labelOf(key)}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={String(row.id ?? row.key ?? row.product_id ?? index)} className="align-top hover:bg-slate-50">{keys.map((key) => <td key={key} className="max-w-72 px-4 py-3 text-slate-700">{display(row[key], key, (amount) => format(amount, currency))}</td>)}</tr>)}</tbody></table></div>;
}

function DataSection({ title, value, currency, format }: { title: string; value: unknown; currency: string; format: (minor: number, currency?: string) => string }) {
  if (Array.isArray(value)) {
    if (value.length && value.every((row) => typeof row === 'object' && row !== null && !Array.isArray(row))) {
      return <section className="space-y-3"><h3 className="font-semibold">{labelOf(title)}</h3><DataTable rows={value as JsonRecord[]} currency={currency} format={format} /></section>;
    }
    return <section className="space-y-2"><h3 className="font-semibold">{labelOf(title)}</h3><div className="flex flex-wrap gap-2">{value.map((item, index) => <span key={index} className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{display(item, title, (amount) => format(amount, currency))}</span>)}</div></section>;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as JsonRecord);
    const metrics = entries.filter(([, item]) => typeof item === 'number' || typeof item === 'string' || typeof item === 'boolean');
    const nested = entries.filter(([, item]) => typeof item === 'object' && item !== null);
    return <section className="space-y-4"><h3 className="font-semibold">{labelOf(title)}</h3>{metrics.length > 0 && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map(([key, item]) => <div key={key} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{labelOf(key)}</p><p className="mt-2 break-words text-lg font-semibold text-slate-900">{display(item, key, (amount) => format(amount, currency))}</p></div>)}</div>}{nested.map(([key, item]) => <DataSection key={key} title={key} value={item} currency={currency} format={format} />)}</section>;
  }
  return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{labelOf(title)}</p><p className="mt-2 text-lg font-semibold">{display(value, title, (amount) => format(amount, currency))}</p></div>;
}

function SalesSeries({ value, currency, format }: { value: JsonRecord; currency: string; format: (minor: number, currency?: string) => string }) {
  const labels = Array.isArray(value.labels) ? value.labels as string[] : [];
  const current = value.current as JsonRecord | undefined;
  const gross = Array.isArray(current?.gross) ? current.gross as number[] : [];
  const max = Math.max(...gross, 1);
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Sales trend</h3><p className="mt-1 text-xs text-slate-500">Gross sales by period · {currency}</p></div>{gross.length > 0 && <p className="text-sm font-bold">{format(gross.reduce((sum, amount) => sum + amount, 0), currency)}</p>}</div><div className="mt-6 flex h-48 items-end gap-1.5 sm:gap-2">{labels.map((label, index) => <div key={`${label}-${index}`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><div className="relative flex h-full w-full items-end justify-center"><span className="absolute -top-5 hidden whitespace-nowrap text-[10px] text-slate-500 group-hover:block">{format(gross[index] ?? 0, currency)}</span><div className="w-full max-w-8 rounded-t-md bg-emerald-500 group-hover:bg-emerald-600" style={{ height: `${Math.max(3, ((gross[index] ?? 0) / max) * 100)}%` }} /></div><span className="w-full truncate text-center text-[9px] text-slate-400">{label.slice(-5)}</span></div>)}</div></section>;
}

export default function AdminAnalytics() {
  const { report: routeReport } = useParams();
  const navigate = useNavigate();
  const { format, currency: storeCurrency, store } = useStore();
  const { toast } = useToast();
  const reportSlug = routeReport ?? 'sales';
  const selected = reports.find((item) => item.slug === reportSlug) ?? reports[0];
  const [draft, setDraft] = useState<Period>(initialPeriod);
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [analyticsCurrency, setAnalyticsCurrency] = useState('');
  const [breakdownBy, setBreakdownBy] = useState('product');
  const [customerId, setCustomerId] = useState('');
  const [validationError, setValidationError] = useState('');
  const selectedCurrency = analyticsCurrency || storeCurrency;
  const params = useMemo(() => ({ from: period.from, to: period.to, compare: period.compare, group: period.group, currency: selectedCurrency }), [period, selectedCurrency]);
  const query = useQuery({
    queryKey: ['admin-analytics', reportSlug, params, breakdownBy, customerId],
    enabled: reportSlug !== 'customer-journey' || /^\d+$/.test(customerId),
    queryFn: async () => {
      if (reportSlug === 'definitions') return api<{ data: JsonRecord }>('admin/analytics/definitions', staff);
      if (reportSlug === 'customer-journey') return api<{ data: unknown[] }>(`admin/analytics/customers/${encodeURIComponent(customerId)}/journey`, staff);
      if (reportSlug === 'breakdown') return api<JsonRecord>('admin/analytics/sales/breakdown', { ...staff, query: { ...params, by: breakdownBy } });
      return api<JsonRecord>(`admin/analytics/${selected.path}`, { ...staff, query: params });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.from > draft.to) { setValidationError('The start date must be on or before the end date.'); return; }
    setValidationError('');
    setPeriod(draft);
  };
  const exportSales = async () => {
    try {
      const file = await download('admin/analytics/export/sales', { ...staff, query: params });
      const href = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = 'sales-report.csv';
      anchor.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };
  const payload = (query.data as { data?: unknown } | undefined)?.data;
  const sections = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as JsonRecord : null;
  const reportCurrency = typeof sections?.currency === 'string' ? sections.currency : storeCurrency;
  const series = reportSlug === 'sales' && sections?.series && typeof sections.series === 'object' ? sections.series as JsonRecord : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Store performance</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Analytics</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">Explore sales, customers, traffic, conversion, payments and operations using your store data.</p></div>
        {reportSlug === 'sales' && <button className="btn btn-outline rounded-xl" onClick={() => void exportSales()}>Export CSV</button>}
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1">{reports.map((item) => <Link key={item.slug} to={item.slug === 'sales' ? '/admin/analytics' : `/admin/analytics/${item.slug}`} className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold ${item.slug === reportSlug ? 'bg-[#173c46] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{item.title}</Link>)}</div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4"><h2 className="font-semibold">{selected.title}</h2><p className="mt-1 text-xs text-slate-500">{selected.description}</p></div>
        {reportSlug === 'customer-journey' ? <label className="block max-w-sm"><span className="mb-1 block text-xs font-medium text-slate-600">Customer ID</span><input className="input" type="number" min="1" step="1" inputMode="numeric" value={customerId} onChange={(event) => setCustomerId(event.target.value)} placeholder="Enter a customer ID" /></label> : reportSlug !== 'definitions' && <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">From</span><input type="date" className="input min-w-36" value={draft.from} onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))} required /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">To</span><input type="date" className="input min-w-36" value={draft.to} onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))} required /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Compare</span><select className="input min-w-40" value={draft.compare} onChange={(event) => setDraft((current) => ({ ...current, compare: event.target.value }))}><option value="previous_period">Previous period</option><option value="previous_year">Previous year</option><option value="none">No comparison</option></select></label>
          {reportSlug === 'sales' && <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Group by</span><select className="input min-w-32" value={draft.group} onChange={(event) => setDraft((current) => ({ ...current, group: event.target.value }))}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></label>}
          {reportSlug === 'breakdown' && <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Break down by</span><select className="input min-w-40" value={breakdownBy} onChange={(event) => setBreakdownBy(event.target.value)}><option value="product">Product</option><option value="category">Category</option><option value="country">Country</option><option value="payment_method">Payment method</option><option value="currency">Currency</option><option value="channel">Channel</option></select></label>}
          {store?.currencies && store.currencies.length > 1 && <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Currency</span><select className="input min-w-28" value={selectedCurrency} onChange={(event) => setAnalyticsCurrency(event.target.value)}>{store.currencies.filter((item) => item.code).map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</select></label>}
          <button type="submit" className="btn btn-primary rounded-xl">Apply</button>
          {validationError && <p role="alert" className="w-full text-xs text-red-600">{validationError}</p>}
        </form>}
      </section>

      {query.isLoading ? <PageLoader /> : query.isError ? <ErrorBox error={query.error} retry={() => void query.refetch()} /> : query.data && (
        <div className="space-y-6">
          {reportSlug === 'definitions' && sections && Object.keys(sections).length > 0 ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Object.entries(sections).map(([key, value]) => <article key={key} className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold">{labelOf(key)}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{String(value)}</p></article>)}</div> : null}
          {series && <SalesSeries value={series} currency={reportCurrency} format={format} />}
          {sections && reportSlug !== 'definitions' ? <div className="space-y-6">{Object.entries(sections).filter(([key]) => key !== 'series').map(([key, value]) => <DataSection key={key} title={key} value={value} currency={reportCurrency} format={format} />)}</div> : !sections && Array.isArray(payload) && payload.length > 0 ? <DataTable rows={payload.filter((item): item is JsonRecord => typeof item === 'object' && item !== null)} currency={reportCurrency} format={format} /> : null}
          {reportSlug === 'customer-journey' && Array.isArray(payload) && payload.length === 0 && <p className="rounded-xl bg-white p-6 text-sm text-slate-500">No journey activity was found for this customer.</p>}
          {!sections && !Array.isArray(payload) && <p className="rounded-xl bg-white p-6 text-sm text-slate-500">No analytics data is available for this report.</p>}
        </div>
      )}
      {reportSlug === 'customer-journey' && !/^\d+$/.test(customerId) && <p className="text-sm text-slate-500">Enter a valid customer ID to load its activity timeline.</p>}
      {query.error instanceof ApiError && query.error.status === 403 && <p className="-mt-4 text-xs text-slate-500">Your staff account does not have permission to view this report.</p>}
    </div>
  );
}
