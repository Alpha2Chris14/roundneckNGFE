import { useState } from 'react';
import { storage } from '@/lib/storage';
import { track } from '@/lib/analytics';

export default function ConsentBanner() {
  const [shown, setShown] = useState(storage.consent === null);
  if (!shown) return null;
  const choose = (v: 'granted' | 'denied') => { storage.consent = v; setShown(false); if (v === 'granted') track('page_view'); };
  return (
    <div className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-xl rounded-2xl border border-line bg-white p-4 shadow-xl sm:bottom-5" role="dialog" aria-label="Cookie consent">
      <p className="text-sm text-ink/80">We use privacy-friendly analytics to understand how the shop is used. No ads, nothing sold.</p>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-primary flex-1" onClick={() => choose('granted')}>Accept</button>
        <button className="btn btn-outline flex-1" onClick={() => choose('denied')}>Decline</button>
      </div>
    </div>
  );
}
