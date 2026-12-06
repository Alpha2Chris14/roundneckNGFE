import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { ErrorBox, Empty, PageLoader } from '@/components/ui';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { api, errorMessage } from '@/lib/api';
import type { User } from '@/lib/types';

type ConversationStatus = 'open' | 'waiting' | 'resolved';
interface SupportMessage {
  id: number;
  sender_type: 'customer' | 'staff' | 'note' | string;
  body: string;
  created_at: string;
}
interface ConversationRow {
  id: number;
  name?: string | null;
  email: string;
  subject?: string | null;
  status: ConversationStatus;
  assigned_to?: number | null;
  assignee?: { id: number; name: string } | null;
  unread_count?: number;
  last_message_at?: string | null;
}
interface ConversationDetail extends ConversationRow {
  messages: SupportMessage[];
}
interface SupportListResponse {
  data: ConversationRow[];
  meta?: { total?: number; current_page?: number };
}
interface SupportDetailResponse {
  data: ConversationDetail;
  order?: { number: string; status: string; payment_status: string; total: number; currency: string } | null;
}

const staffAuth = { auth: 'staff' as const };

function initials(name: string | null | undefined, email: string): string {
  const value = name?.trim() || email;
  return value.split(/[\s@]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export default function AdminSupportInbox() {
  const { user } = useOutletContext<{ user: User }>();
  const { format } = useStore();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | ConversationStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [internal, setInternal] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const list = useQuery({
    queryKey: ['admin-support-conversations', filter],
    queryFn: () => api<SupportListResponse>('admin/support/conversations', {
      ...staffAuth,
      query: filter === 'all' ? { page: 1 } : { page: 1, status: filter },
    }),
    refetchInterval: 15_000,
  });
  const conversations = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (list.data?.data ?? []).filter((conversation) =>
      !needle || [conversation.name, conversation.email, conversation.subject]
        .some((value) => value?.toLowerCase().includes(needle)),
    );
  }, [list.data?.data, search]);

  useEffect(() => {
    if (selectedId === null && conversations.length > 0) setSelectedId(conversations[0].id);
    if (selectedId !== null && !conversations.some((conversation) => conversation.id === selectedId) && !list.isLoading) {
      setSelectedId(conversations[0]?.id ?? null);
    }
  }, [conversations, list.isLoading, selectedId]);

  const detail = useQuery({
    queryKey: ['admin-support-conversation', selectedId],
    enabled: selectedId !== null,
    queryFn: () => api<SupportDetailResponse>(`admin/support/conversations/${selectedId}`, staffAuth),
    refetchInterval: 10_000,
  });
  const conversation = detail.data?.data;
  const order = detail.data?.order ?? null;

  useEffect(() => {
    if (conversation?.messages.length) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation?.id, conversation?.messages.length]);

  const reply = useMutation({
    mutationFn: (values: { message: string; internal: boolean }) => api(`admin/support/conversations/${selectedId}/reply`, {
      ...staffAuth,
      method: 'POST',
      body: values,
    }),
    onSuccess: () => {
      setDraft('');
      setInternal(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-support-conversation', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-support-conversations'] });
      toast(internal ? 'Internal note added.' : 'Reply sent to the customer.');
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  const updateConversation = useMutation({
    mutationFn: (body: { status?: ConversationStatus; assigned_to?: number | null }) => api(
      `admin/support/conversations/${selectedId}`,
      { ...staffAuth, method: 'PUT', body },
    ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-support-conversation', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-support-conversations'] });
      toast('Conversation updated.');
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  const sendReply = (event: FormEvent) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || selectedId === null) return;
    reply.mutate({ message, internal });
  };

  const canAssign = user.permissions?.includes('support.assign') ?? false;

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-indigo-700">Customer care</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Support inbox</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Read the whole conversation, reply to customers, and keep the team up to date.</p>
      </header>

      <section className="grid min-h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-slate-200 lg:border-b-0 lg:border-r">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <label className="block">
              <span className="sr-only">Search conversations</span>
              <input className="input bg-slate-50" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers or messages…" />
            </label>
            <label className="block">
              <span className="sr-only">Filter conversations</span>
              <select className="input" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
                <option value="all">All conversations</option>
                <option value="open">Needs a reply</option>
                <option value="waiting">Waiting for customer</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.isLoading ? <div className="p-8"><PageLoader /></div>
              : list.isError ? <div className="p-4"><ErrorBox error={list.error} retry={() => void list.refetch()} /></div>
                : conversations.length === 0 ? <Empty title="No conversations here" />
                  : conversations.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => { setSelectedId(item.id); setDraft(''); setInternal(false); }}
                      className={`flex w-full items-start gap-3 border-b border-slate-100 p-4 text-left transition hover:bg-indigo-50/50 ${selectedId === item.id ? 'bg-indigo-50' : ''}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">{initials(item.name, item.email)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">{item.name || item.email}</span>
                          {!!item.unread_count && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-indigo-700 px-1 text-[10px] font-bold text-white">{item.unread_count}</span>}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">{item.subject || item.email}</span>
                        <span className="mt-2 flex items-center justify-between gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.status === 'resolved' ? 'bg-slate-100 text-slate-600' : item.status === 'waiting' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'}`}>{item.status === 'open' ? 'Needs a reply' : item.status === 'waiting' ? 'Waiting for customer' : 'Resolved'}</span>
                          <span className="truncate text-[10px] text-slate-400">{item.assignee?.name ? `With ${item.assignee.name}` : 'Unassigned'}</span>
                        </span>
                      </span>
                    </button>
                  ))}
          </div>
        </aside>

        <div className="flex min-h-[620px] min-w-0 flex-col">
          {!selectedId ? <Empty title="Choose a conversation" />
            : detail.isLoading ? <PageLoader />
              : detail.isError ? <div className="m-auto p-5"><ErrorBox error={detail.error} retry={() => void detail.refetch()} /></div>
                : conversation ? <>
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">{initials(conversation.name, conversation.email)}</span>
                      <div className="min-w-0"><h2 className="truncate font-semibold">{conversation.name || conversation.email}</h2><p className="truncate text-xs text-slate-500">{conversation.email}{conversation.subject ? ` · ${conversation.subject}` : ''}</p></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canAssign && conversation.assigned_to !== user.id && <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50" onClick={() => updateConversation.mutate({ assigned_to: user.id })} disabled={updateConversation.isPending}>Assign to me</button>}
                      <label className="sr-only" htmlFor="support-status">Conversation status</label>
                      <select id="support-status" className="input !w-auto py-2 text-xs" value={conversation.status} disabled={updateConversation.isPending} onChange={(event) => updateConversation.mutate({ status: event.target.value as ConversationStatus })}>
                        <option value="open">Needs a reply</option>
                        <option value="waiting">Waiting for customer</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                  </header>

                  {order && <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 sm:px-6">
                    Order <strong className="text-slate-900">{order.number}</strong> · {order.status.replace(/_/g, ' ')} · {format(order.total, order.currency)}
                  </div>}

                  <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-6" aria-label="Conversation messages">
                    {conversation.messages.map((message) => {
                      const note = message.sender_type === 'note';
                      const customer = message.sender_type === 'customer';
                      return <div key={message.id} className={`flex ${customer ? 'justify-start' : 'justify-end'}`}>
                        <article className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[75%] ${note ? 'border border-amber-200 bg-amber-50 text-amber-950' : customer ? 'rounded-bl-md border border-slate-200 bg-white text-slate-800' : 'rounded-br-md bg-indigo-700 text-white'}`}>
                          <p className={`mb-1 text-[10px] font-bold uppercase tracking-wide ${note ? 'text-amber-800' : customer ? 'text-slate-400' : 'text-indigo-100'}`}>{note ? 'Staff note · only your team can see this' : customer ? 'Customer' : 'Your team'}</p>
                          <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.body}</p>
                          <time className={`mt-2 block text-right text-[10px] ${note ? 'text-amber-700' : customer ? 'text-slate-400' : 'text-indigo-100'}`} dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time>
                        </article>
                      </div>;
                    })}
                    {conversation.messages.length === 0 && <Empty title="No messages yet" />}
                    <div ref={bottomRef} />
                  </div>

                  <form onSubmit={sendReply} className="space-y-3 border-t border-slate-100 bg-white p-4 sm:px-6">
                    <label className="block">
                      <span className="sr-only">{internal ? 'Internal note' : 'Reply to customer'}</span>
                      <textarea className="input min-h-24 resize-y" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} placeholder={internal ? '💬 Leave a note for your team…' : '💬 Write a helpful reply to the customer…'} required />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} /> Add an internal note instead</label>
                      <button className="btn rounded-xl bg-indigo-700 text-white hover:bg-indigo-800" disabled={reply.isPending || !draft.trim()}>{reply.isPending ? 'Sending…' : internal ? 'Add note' : 'Send reply'}</button>
                    </div>
                    {reply.isError && <p role="alert" className="text-sm text-rose-700">{errorMessage(reply.error)}</p>}
                  </form>
                </> : null}
        </div>
      </section>
    </div>
  );
}
