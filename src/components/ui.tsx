import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api';

export function Spinner({ className = '' }: { className?: string }) {
  return <div role="status" aria-label="Loading" className={`h-6 w-6 animate-spin rounded-full border-2 border-ink/15 border-t-ink ${className}`} />;
}
export const PageLoader = () => <div className="grid min-h-[40vh] place-items-center"><Spinner /></div>;

export function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Something went wrong';
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <p className="text-sm text-red-800">{msg}</p>
      {retry && <button onClick={retry} className="btn btn-outline mt-3">Try again</button>}
    </div>
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}{error && <span className="mt-1 block text-xs text-red-600">{error}</span>}</label>;
}

export function Skeleton({ className = '' }: { className?: string }) { return <div className={`animate-pulse rounded-xl bg-mist ${className}`} />; }

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="py-16 text-center"><p className="text-lg font-medium">{title}</p><div className="mt-3 text-sm text-ink/60">{children}</div></div>;
}

export function StatusBadge({ value }: { value: string }) {
  const tone: Record<string, string> = {
    paid: 'bg-green-100 text-green-800', delivered: 'bg-green-100 text-green-800', completed: 'bg-green-100 text-green-800', confirmed: 'bg-blue-100 text-blue-800',
    shipped: 'bg-blue-100 text-blue-800', processing: 'bg-blue-100 text-blue-800', pending: 'bg-amber-100 text-amber-800', pending_verification: 'bg-amber-100 text-amber-800',
    partially_paid: 'bg-amber-100 text-amber-800', unpaid: 'bg-amber-100 text-amber-800', cancelled: 'bg-red-100 text-red-800', failed: 'bg-red-100 text-red-800', refunded: 'bg-gray-200 text-gray-800',
  };
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${tone[value] ?? 'bg-gray-100 text-gray-700'}`}>{value.replace(/_/g, ' ')}</span>;
}
