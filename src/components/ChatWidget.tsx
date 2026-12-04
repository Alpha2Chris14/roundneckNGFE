import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { IconChat, IconX } from './icons';

interface Msg { id: number; sender_type: 'customer' | 'staff'; body: string; created_at: string }
interface Convo { id: number; subject: string; status: string; messages: Msg[] }
const KEY = 'shop.chat';
const readToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export default function ChatWidget() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(readToken());
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const convo = useQuery({
    queryKey: ['chat', token], enabled: !!token && open, refetchInterval: open ? 5000 : false,
    queryFn: async () => (await api<{ data: Convo }>(`support/conversations/${token}`, { auth: 'none' })).data,
  });
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [convo.data?.messages.length, open]);

  const start = useMutation({
    mutationFn: () => api<{ data: { token: string } }>('support/conversations', { method: 'POST', body: { message: text, email: user?.email ?? email, name: user?.name } }),
    onSuccess: (r) => { try { localStorage.setItem(KEY, r.data.token); } catch { /* ignore */ } setToken(r.data.token); setText(''); },
  });
  const send = useMutation({
    mutationFn: () => api(`support/conversations/${token}/messages`, { method: 'POST', auth: 'none', body: { message: text } }),
    onSuccess: () => { setText(''); qc.invalidateQueries({ queryKey: ['chat', token] }); },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr('');
    if (!text.trim()) return;
    try { await (token ? send.mutateAsync() : start.mutateAsync()); } catch (x) { setErr(errorMessage(x)); }
  };

  return (
    <>
      <button onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close chat' : 'Chat with us'} className="fixed bottom-4 right-4 z-[55] grid h-12 w-12 place-items-center rounded-full bg-ink text-white shadow-xl transition hover:scale-105 sm:bottom-6 sm:right-6">
        {open ? <IconX /> : <IconChat />}
      </button>
      {open && (
        <div className="fixed bottom-20 right-4 z-[55] flex h-[460px] max-h-[70svh] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl sm:right-6" role="dialog" aria-label="Chat with support">
          <div className="bg-ink px-4 py-3 text-sm font-semibold text-white">Chat with us</div>
          <div className="flex-1 space-y-2 overflow-y-auto bg-mist p-3">
            {!token && <p className="rounded-xl bg-white p-3 text-sm text-ink/70">Hi 👋 Ask us anything about your order or products. We reply here and by email.</p>}
            {convo.data?.messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender_type === 'customer' ? 'justify-end' : ''}`}>
                <p className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.sender_type === 'customer' ? 'bg-ink text-white' : 'bg-white'}`}>{m.body}</p>
              </div>
            ))}
            <div ref={end} />
          </div>
          <form onSubmit={submit} className="space-y-2 border-t border-line p-3">
            {!token && !user && <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="Your email" aria-label="Your email" />}
            {err && <p className="text-xs text-red-600">{err}</p>}
            <div className="flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} className="input" placeholder="Type a message" aria-label="Message" maxLength={4000} />
              <button className="btn btn-primary" disabled={start.isPending || send.isPending}>Send</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
