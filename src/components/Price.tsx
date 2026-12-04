import { useStore } from '@/context/StoreContext';

export function Price({ price, original, currency, className = '' }: { price: number | null; original?: number | null; currency?: string; className?: string }) {
  const { format } = useStore();
  if (price === null) return null;
  return (
    <span className={className}>
      <span className="font-semibold">{format(price, currency)}</span>
      {original != null && original > price && <span className="ml-2 text-ink/45 line-through">{format(original, currency)}</span>}
    </span>
  );
}
