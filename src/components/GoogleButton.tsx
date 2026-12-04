import { useEffect, useRef } from 'react';

interface GoogleId { initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void; renderButton: (el: HTMLElement, o: Record<string, unknown>) => void }
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/** "Sign in with Google": the credential (ID token) goes to POST /auth/google, where the API verifies it. */
export default function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!CLIENT_ID) return;
    let tries = 0;
    const t = setInterval(() => {
      if (window.google?.accounts?.id && ref.current) {
        clearInterval(t);
        window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => onToken(r.credential) });
        window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', width: 320, text: 'continue_with' });
      } else if (++tries > 40) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, [onToken]);
  if (!CLIENT_ID) return null;
  return <div className="flex justify-center"><div ref={ref} /></div>;
}
