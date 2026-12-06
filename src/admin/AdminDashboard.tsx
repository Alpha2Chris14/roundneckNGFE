import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ErrorBox, PageLoader, StatusBadge } from '@/components/ui';

interface DashboardOverview {
  currency: string;
  today: { orders: number; gross: number; net: number; aov: number; items: number; sessions: number; conversion_rate: number; new_customers: number };
  vs_yesterday: Record<string, number>;
  last_7_days: { labels: string[]; gross: number[]; orders: number[] };
  needs_attention: Record<string, number>;
}
interface OrderRow { id: number; number: string; email: string; status: string; payment_status: string; fulfillment_status: string; currency: string; total: number; placed_at: string; items: number }
interface NotificationRow { id: string | number; title?: string; message?: string; data?: { message?: string }; read_at?: string | null; created_at?: string }

const attentionLinks: { key: string; title: string; to: string }[] = [
  { key: 'orders_to_fulfil', title: 'Orders to fulfil', to: '/admin/orders?status=confirmed' },
  { key: 'pending_transfers', title: 'Payments to verify', to: '/admin/payments?view=pending' },
  { key: 'low_stock_variants', title: 'Low-stock variants', to: '/admin/inventory' },
  { key: 'unanswered_chats', title: 'Unanswered conversations', to: '/admin/support?status=open' },
  { key: 'failed_payments_24h', title: 'Failed payments in the last 24 hours', to: '/admin/payments' },
  { key: 'reviews_to_moderate', title: 'Reviews to moderate', to: '/admin/content?tab=reviews' },
];

function MetricCard({ title, value, note, change, accent = false }: { title: string; value: string; note: string; change?: number; accent?: boolean }) {
  return (
    <article className={`rounded-2xl border p-5 shadow-sm ${accent ? 'border-[#173c46] bg-[#173c46] text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
      <p className={`text-xs font-semibold uppercase tracking-[.12em] ${accent ? 'text-white/60' : 'text-slate-500'}`}>{title}</p>
      <div className="mt-3 flex items-end justify-between gap-2"><p className="text-2xl font-bold tracking-tight sm:text-[28px]">{value}</p>{change !== undefined && <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${accent ? 'bg-white/10 text-white' : change >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{change > 0 ? '+' : ''}{change}%</span>}</div>
      <p className={`mt-2 text-xs ${accent ? 'text-white/55' : 'text-slate-500'}`}>{note}</p>
    </article>
  );
}

function SalesChart({ data }: { data: DashboardOverview['last_7_days'] }) {
  const max = Math.max(...data.gross, 1);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Sales over time</h2><p className="mt-1 text-xs text-slate-500">Gross sales and orders · last 7 days</p></div><Link to="/admin/analytics/sales" className="text-xs font-semibold text-emerald-800 hover:underline">View report →</Link></div>
      <div className="mt-7 flex h-48 items-end gap-2 sm:gap-4">
        {data.labels.map((label, index) => {
          const height = Math.max(5, (data.gross[index] / max) * 100);
          return <div key={label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <div className="relative flex h-full w-full items-end justify-center">
              <span className="absolute -top-5 hidden whitespace-nowrap text-[10px] text-slate-500 group-hover:block">{data.orders[index]} orders</span>
              <div title={`${data.orders[index]} orders`} className="w-full max-w-12 rounded-t-lg bg-emerald-500 transition hover:bg-emerald-600" style={{ height: `${height}%` }} />
            </div>
            <span className="w-full truncate text-center text-[10px] text-slate-400">{new Date(`${label}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
          </div>;
        })}
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const { format } = useStore();
  const overview = useQuery({ queryKey: ['admin-dashboard-overview'], queryFn: async () => (await api<{ data: DashboardOverview }>('admin/analytics/overview', { auth: 'staff' })).data });
  const orders = useQuery({ queryKey: ['admin-dashboard-orders'], queryFn: async () => (await api<{ data: OrderRow[] }>('admin/orders', { auth: 'staff', query: { per_page: 5 } })).data });
  const notifications = useQuery({ queryKey: ['admin-dashboard-notifications'], queryFn: async () => (await api<{ data: NotificationRow[] }>('admin/notifications', { auth: 'staff', query: { per_page: 5 } })).data });

  if (overview.isLoading) return <PageLoader />;
  if (overview.isError || !overview.data) return <ErrorBox error={overview.error} retry={() => void overview.refetch()} />;
  const report = overview.data;
  const attention = attentionLinks.filter((item) => (report.needs_attention[item.key] ?? 0) > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Store overview</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Your store today</h1><p className="mt-1 text-sm text-slate-500">Here’s what’s happening with your store today.</p></div>
        <Link to="/admin/analytics" className="btn btn-outline rounded-xl">Explore analytics <span aria-hidden="true">→</span></Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Total sales today" value={format(report.today.gross, report.currency)} note={`${report.today.orders} orders today`} change={report.vs_yesterday.gross} accent />
        <MetricCard title="Sessions" value={report.today.sessions.toLocaleString()} note={`${report.today.conversion_rate}% conversion rate`} change={report.vs_yesterday.sessions} />
        <MetricCard title="Average order value" value={format(report.today.aov, report.currency)} note={`${report.today.items} items sold today`} change={report.vs_yesterday.aov} />
        <MetricCard title="New customers" value={report.today.new_customers.toLocaleString()} note="Today" change={report.vs_yesterday.new_customers} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,.8fr)]">
        <div className="space-y-5">
          <SalesChart data={report.last_7_days} />
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold">Recent orders</h2><p className="mt-1 text-xs text-slate-500">Latest activity from your customers</p></div><Link to="/admin/orders" className="text-xs font-semibold text-emerald-800 hover:underline">View all →</Link></div>
            {orders.isError ? <div className="p-5"><ErrorBox error={orders.error} retry={() => void orders.refetch()} /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Payment</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Total</th></tr></thead><tbody className="divide-y divide-slate-100">{(orders.data ?? []).slice(0, 5).map((order) => <tr key={order.id} className="hover:bg-slate-50"><td className="px-5 py-3"><Link to={`/admin/orders?id=${order.id}`} className="font-semibold text-emerald-900 hover:underline">{order.number}</Link><span className="mt-0.5 block text-[11px] text-slate-400">{order.placed_at ? new Date(order.placed_at).toLocaleString() : ''}</span></td><td className="px-5 py-3 text-slate-600">{order.email}</td><td className="px-5 py-3"><StatusBadge value={order.payment_status} /></td><td className="px-5 py-3"><StatusBadge value={order.status} /></td><td className="px-5 py-3 text-right font-medium">{format(order.total, order.currency)}</td></tr>)}</tbody></table>{!orders.isLoading && !orders.data?.length && <p className="p-6 text-center text-sm text-slate-500">No orders yet.</p>}</div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between"><div><h2 className="font-semibold">Needs attention</h2><p className="mt-1 text-xs text-slate-500">Items that may need your review</p></div><span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">{attention.length}</span></div>
            <div className="mt-4 divide-y divide-slate-100">{attention.length ? attention.map((item) => <Link key={item.key} to={item.to} className="flex items-center justify-between gap-3 py-3 text-sm hover:text-emerald-800"><span className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700">!</span>{item.title}</span><span className="font-bold">{report.needs_attention[item.key]} <span className="ml-1 text-slate-400">→</span></span></Link>) : <p className="py-5 text-sm text-slate-500">You’re all caught up.</p>}</div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between"><div><h2 className="font-semibold">Recent notifications</h2><p className="mt-1 text-xs text-slate-500">Updates for your staff account</p></div><Link to="/admin/notifications" className="text-xs font-semibold text-emerald-800 hover:underline">All</Link></div>
            {notifications.isError ? <div className="mt-4"><ErrorBox error={notifications.error} retry={() => void notifications.refetch()} /></div> : <ul className="mt-3 divide-y divide-slate-100">{(notifications.data ?? []).slice(0, 5).map((item) => <li key={item.id} className="flex gap-3 py-3"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read_at ? 'bg-slate-200' : 'bg-emerald-500'}`} /><div className="min-w-0"><p className="line-clamp-2 text-sm text-slate-700">{item.title ?? item.message ?? item.data?.message ?? 'Store update'}</p><p className="mt-1 text-[11px] text-slate-400">{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</p></div></li>)}</ul>}
            {!notifications.isLoading && !notifications.data?.length && <p className="py-5 text-sm text-slate-500">No new notifications.</p>}
          </section>

          <div className="grid grid-cols-2 gap-3">
            <Link to="/admin/products" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><span className="text-lg">＋</span><p className="mt-2 text-sm font-semibold">Add product</p><p className="mt-1 text-xs text-slate-500">Manage your catalog</p></Link>
            <Link to="/admin/discounts" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><span className="text-lg">％</span><p className="mt-2 text-sm font-semibold">Create discount</p><p className="mt-1 text-xs text-slate-500">Grow your sales</p></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
