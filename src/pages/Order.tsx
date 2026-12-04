import { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import OrderView from '@/components/OrderView';
import { ErrorBox, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { storage } from '@/lib/storage';
import type { Order } from '@/lib/types';

export default function OrderPage() {
  const { number = '' } = useParams();
  const [sp] = useSearchParams();
  const urlToken = sp.get('token');
  const token = urlToken || storage.orderToken(number);
  const started = useRef(Date.now());
  useEffect(() => { if (urlToken) storage.saveOrderToken(number, urlToken); }, [urlToken, number]);

  const q = useQuery({
    queryKey: ['order', number, token], retry: false,
    queryFn: async () => (await api<{ data: Order }>(`orders/${number}`, { query: { token } })).data,
    // After a Paystack redirect, poll until the webhook marks the order paid (max ~2 minutes). Never trust the redirect itself.
    refetchInterval: (query) => {
      const o = query.state.data;
      if (!o) return false;
      if (o.payment_status === 'unpaid' && o.status === 'pending' && Date.now() - started.current < 120_000) return 3000;
      if (o.payment_status === 'pending_verification') return 30_000;
      return false;
    },
  });

  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <div className="container-x py-20"><ErrorBox error={q.error} /></div>;
  const o = q.data!;
  return (
    <div className="container-x py-10">
      <div className="mb-6"><h1 className="text-3xl font-semibold tracking-tight">Order {o.number}</h1><p className="text-sm text-ink/55">Placed {new Date(o.placed_at).toLocaleString()}</p></div>
      <OrderView order={o} token={token} onChange={() => q.refetch()} />
    </div>
  );
}
