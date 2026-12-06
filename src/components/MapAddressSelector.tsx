import { lazy, Suspense, useState } from 'react';
import type { MapAddress } from '@/lib/types';

const MapAddressPicker = lazy(() => import('@/components/MapAddressPicker'));

export function MapAddressSelector({ value, onChange }: { value: MapAddress; onChange: (value: MapAddress) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const hasLocation = typeof value.latitude === 'number' && typeof value.longitude === 'number';

  return (
    <div className="space-y-3">
      <button type="button" className="btn btn-outline" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
        {isOpen ? 'Close map picker' : hasLocation ? 'Change location on map' : 'Choose on map'}
      </button>
      {isOpen && (
        <Suspense fallback={<p className="text-sm text-slate-500">Loading map…</p>}>
          <MapAddressPicker value={value} onChange={onChange} />
        </Suspense>
      )}
    </div>
  );
}
