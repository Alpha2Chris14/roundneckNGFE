import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Field } from '@/components/ui';
import { IconPlus, IconTrash } from '@/components/icons';
import { useToast } from '@/context/ToastContext';
import { ApiError, api, errorMessage } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import type { RunwaySettings } from '@/lib/types';

interface LookRow { id: number; title: string; slug: string; image_url: string | null; is_active: boolean; position: number; pins_count: number; instagram_handle: string | null }
interface VariantRow { id: number; title: string }
interface PinDraft { key: string; product_id: number | null; variant_id: number | null; variants: VariantRow[]; name: string; label: string; x: number; y: number }
interface LookFull extends LookRow { pins: { id: number; product_id: number; variant_id: number | null; label: string | null; x: number; y: number; product?: { id: number; name: string; variants: VariantRow[] } }[] }
interface ProdRow { id: number; name: string; image: string | null }

const staff = { auth: 'staff' as const };
const clamp = (n: number) => Math.max(0, Math.min(100, n));

function ProductPicker({ onPick }: { onPick: (p: ProdRow) => void }) {
  const [q, setQ] = useState(''); const dq = useDebounced(q, 250);
  const res = useQuery({ queryKey: ['admin-products', dq], enabled: dq.length >= 1, queryFn: async () => (await api<{ data: ProdRow[] }>('admin/products', { ...staff, query: { q: dq, per_page: 8, status: 'active' } })).data });
  return (
    <div className="relative">
      <input className="input" autoFocus placeholder="Search product to link…" value={q} onChange={(e) => setQ(e.target.value)} />
      {!!res.data?.length && <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-line bg-white shadow-lg">{res.data.map((p) => <li key={p.id}><button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-mist">{p.image && <img src={p.image} alt="" className="h-8 w-7 rounded object-cover" />}{p.name}</button></li>)}</ul>}
      {res.data?.length === 0 && dq && <p className="mt-1 text-xs text-ink/50">No active products match.</p>}
    </div>
  );
}

export default function LooksEditor() {
  const qc = useQueryClient(); const { toast } = useToast();
  const list = useQuery({ queryKey: ['admin-looks'], queryFn: async () => (await api<{ data: LookRow[] }>('admin/looks', staff)).data });
  const [sel, setSel] = useState<number | 'new' | null>(null);
  const [title, setTitle] = useState(''); const [handle, setHandle] = useState(''); const [active, setActive] = useState(true);
  const [pins, setPins] = useState<PinDraft[]>([]); const [imgUrl, setImgUrl] = useState<string | null>(null); const [file, setFile] = useState<File | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null); const [err, setErr] = useState<ApiError | null>(null);
  const stage = useRef<HTMLDivElement>(null); const drag = useRef<string | null>(null);

  // load a look into the form
  useEffect(() => {
    if (sel === null) return;
    setErr(null); setFile(null); setPickFor(null);
    if (sel === 'new') { setTitle(''); setHandle(''); setActive(true); setPins([]); setImgUrl(null); return; }
    api<{ data: LookFull }>(`admin/looks/${sel}`, staff).then((r) => {
      const l = r.data; setTitle(l.title); setHandle(l.instagram_handle ?? ''); setActive(l.is_active); setImgUrl(l.image_url);
      setPins(l.pins.map((p) => ({ key: `p${p.id}`, product_id: p.product_id, variant_id: p.variant_id, variants: p.product?.variants ?? [], name: p.product?.name ?? `Product #${p.product_id}`, label: p.label ?? '', x: p.x, y: p.y })));
    }).catch((e) => toast(errorMessage(e), 'error'));
  }, [sel, toast]);
  useEffect(() => { if (file) { const u = URL.createObjectURL(file); setImgUrl(u); return () => URL.revokeObjectURL(u); } }, [file]);

  const pointFrom = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: Math.round(clamp(((e.clientX - r.left) / r.width) * 100) * 10) / 10, y: Math.round(clamp(((e.clientY - r.top) / r.height) * 100) * 10) / 10 };
  };
  const addPin = (e: React.MouseEvent) => {
    if (drag.current || pins.length >= 12) return;
    const r = stage.current!.getBoundingClientRect();
    const key = `n${Date.now()}`;
    setPins((p) => [...p, { key, product_id: null, variant_id: null, variants: [], name: '', label: '', x: Math.round(clamp(((e.clientX - r.left) / r.width) * 100) * 10) / 10, y: Math.round(clamp(((e.clientY - r.top) / r.height) * 100) * 10) / 10 }]);
    setPickFor(key);
  };
  const move = (e: React.PointerEvent) => { if (!drag.current) return; const pt = pointFrom(e); setPins((ps) => ps.map((p) => (p.key === drag.current ? { ...p, ...pt } : p))); };
  const patchPin = (key: string, patch: Partial<PinDraft>) => setPins((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const save = useMutation({
    mutationFn: async () => {
      if (pins.some((p) => !p.product_id)) throw new Error('Every pin needs a linked product.');
      const body = { title, instagram_handle: handle || null, is_active: active, pins: pins.map((p) => ({ product_id: p.product_id, variant_id: p.variant_id, label: p.label || null, x: p.x, y: p.y })) };
      const saved = sel === 'new' ? (await api<{ data: { id: number } }>('admin/looks', { ...staff, method: 'POST', body })).data : (await api<{ data: { id: number } }>(`admin/looks/${sel}`, { ...staff, method: 'PUT', body })).data;
      if (file) { const form = new FormData(); form.append('image', file); await api(`admin/looks/${saved.id}/image`, { ...staff, method: 'POST', form }); }
      return saved.id;
    },
    onSuccess: (id) => { toast('Look saved'); qc.invalidateQueries({ queryKey: ['admin-looks'] }); qc.invalidateQueries({ queryKey: ['looks'] }); setFile(null); setSel(id); },
    onError: (e) => { if (e instanceof ApiError) setErr(e); toast(errorMessage(e), 'error'); },
  });
  const remove = useMutation({
    mutationFn: () => api(`admin/looks/${sel}`, { ...staff, method: 'DELETE' }),
    onSuccess: () => { toast('Look deleted'); setSel(null); qc.invalidateQueries({ queryKey: ['admin-looks'] }); qc.invalidateQueries({ queryKey: ['looks'] }); },
  });
  const reorder = async (i: number, dir: -1 | 1) => {
    const ids = (list.data ?? []).map((l) => l.id); const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await api('admin/looks-reorder', { ...staff, method: 'PUT', body: { ids } });
    qc.invalidateQueries({ queryKey: ['admin-looks'] }); qc.invalidateQueries({ queryKey: ['looks'] });
  };

  const editing = sel !== null;
  const numbered = useMemo(() => pins.map((p, i) => ({ ...p, n: i + 1 })), [pins]);

  return (
    <div className="mx-auto grid max-w-7xl gap-6 p-4 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-4">
        <div className="card p-3">
          <div className="mb-2 flex items-center justify-between px-1"><p className="text-sm font-semibold">Looks</p><button onClick={() => setSel('new')} className="btn btn-primary py-1.5 text-xs"><IconPlus width={14} height={14} />New</button></div>
          <ul className="space-y-1">{list.data?.map((l, i) => (
            <li key={l.id} className={`flex items-center gap-2 rounded-xl p-1.5 ${sel === l.id ? 'bg-mist' : ''}`}>
              <button onClick={() => setSel(l.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left"><span className="h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-mist">{l.image_url && <img src={l.image_url} alt="" className="h-full w-full object-contain" />}</span><span className="min-w-0"><span className="block truncate text-sm font-medium">{l.title}</span><span className="text-[11px] text-ink/50">{l.pins_count} pins {!l.is_active && '· hidden'}</span></span></button>
              <span className="flex flex-col"><button aria-label="Move up" onClick={() => reorder(i, -1)} className="px-1 text-xs text-ink/40 hover:text-ink">▲</button><button aria-label="Move down" onClick={() => reorder(i, 1)} className="px-1 text-xs text-ink/40 hover:text-ink">▼</button></span>
            </li>))}
          </ul>
          {list.data?.length === 0 && <p className="px-1 py-3 text-xs text-ink/50">No looks yet. Click New.</p>}
        </div>
        <RunwaySettingsCard />
      </aside>

      {!editing ? <div className="card grid place-items-center p-16 text-center text-sm text-ink/55">Select a look or create a new one.<br />Use a tall, transparent PNG/WebP cut-out of the model for the runway effect.</div> : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="card p-4">
            <p className="mb-2 text-sm font-medium">Photo: click on the garment to add a numbered pin, drag pins to adjust.</p>
            <div className="mx-auto w-fit max-w-full touch-none select-none rounded-xl bg-[repeating-conic-gradient(#f1f1ef_0%_25%,#fff_0%_50%)] bg-[length:20px_20px]">
              <div ref={stage} className="relative inline-block max-w-full" onPointerMove={move} onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }} onClick={imgUrl ? addPin : undefined} style={{ cursor: imgUrl ? 'crosshair' : 'default' }}>
                {imgUrl ? <img src={imgUrl} alt="Look" draggable={false} className="block max-h-[72vh] w-auto max-w-full" /> : <div className="grid h-[50vh] w-72 place-items-center text-sm text-ink/40">Upload a photo first</div>}
                {numbered.map((p) => (
                  <button key={p.key} type="button" aria-label={`Pin ${p.n}`} onClick={(e) => { e.stopPropagation(); setPickFor(p.key); }}
                    onPointerDown={(e) => { e.stopPropagation(); drag.current = p.key; (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId); }}
                    className={`absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full border-2 text-xs font-bold shadow-md ${p.product_id ? 'border-white bg-ink text-white' : 'border-amber-400 bg-amber-100 text-amber-900'}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}>{p.n}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card space-y-3 p-4">
              <Field label="Look title (e.g. The City Edit)" error={err?.field('title')}><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label="Instagram credit" error={err?.field('instagram_handle')}><input className="input" placeholder="@brand.studio" value={handle} onChange={(e) => setHandle(e.target.value)} /></Field>
              <Field label="Model photo (PNG/WebP/JPG, max 8 MB)" error={err?.field('image')}><input type="file" accept="image/png,image/webp,image/jpeg" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible on the storefront</label>
            </div>

            <div className="card p-4">
              <p className="mb-2 text-sm font-semibold">Pins ({pins.length}/12)</p>
              {pins.length === 0 && <p className="text-xs text-ink/50">Click the photo to place the first pin.</p>}
              <ul className="space-y-2">{numbered.map((p) => (
                <li key={p.key} className={`rounded-xl border p-2.5 ${pickFor === p.key ? 'border-ink' : 'border-line'}`}>
                  <div className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-xs font-bold text-white">{p.n}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{p.product_id ? p.name : <em className="text-amber-700">Pick a product</em>}</span>
                    <button type="button" onClick={() => setPickFor(pickFor === p.key ? null : p.key)} className="text-xs underline">{p.product_id ? 'Change' : 'Pick'}</button>
                    <button type="button" aria-label={`Delete pin ${p.n}`} onClick={() => setPins((ps) => ps.filter((x) => x.key !== p.key))} className="text-ink/40 hover:text-red-600"><IconTrash width={16} height={16} /></button></div>
                  {pickFor === p.key && <div className="mt-2"><ProductPicker onPick={async (prod) => {
                    try {
                      const detail = await api<{ data: { variants: (VariantRow & { is_active: boolean })[] } }>(`admin/products/${prod.id}`, staff);
                      patchPin(p.key, { product_id: prod.id, variant_id: null, variants: detail.data.variants.filter((variant) => variant.is_active), name: prod.name });
                      setPickFor(null);
                    } catch (error) {
                      toast(errorMessage(error), 'error');
                    }
                  }} /></div>}
                  {p.product_id !== null && p.variants.length > 0 && (
                    <select
                      aria-label={`Variant for pin ${p.n}`}
                      className="input mt-2 py-1.5 text-xs"
                      value={p.variant_id ?? ''}
                      onChange={(event) => patchPin(p.key, { variant_id: event.target.value ? Number(event.target.value) : null })}
                    >
                      <option value="">Use the default variant / choose on product page</option>
                      {p.variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.title}</option>)}
                    </select>
                  )}
                  <input className="input mt-2 py-1.5 text-xs" placeholder="Pill label (defaults to product name)" value={p.label} maxLength={60} onChange={(e) => patchPin(p.key, { label: e.target.value })} />
                </li>))}
              </ul>
            </div>

            {err && !err.errors && <p role="alert" className="text-sm text-red-600">{err.message}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" disabled={save.isPending || !title || (sel === 'new' && !file)} onClick={() => { setErr(null); save.mutate(); }}>{save.isPending ? 'Saving…' : 'Save look'}</button>
              {sel !== 'new' && <button className="btn btn-outline text-red-700" disabled={remove.isPending} onClick={() => window.confirm('Delete this look?') && remove.mutate()}>Delete</button>}
            </div>
            {sel === 'new' && !file && <p className="text-xs text-ink/50">Choose a photo to enable saving.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function RunwaySettingsCard() {
  const { toast } = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-runway'], queryFn: async () => (await api<{ data: { runway: Partial<RunwaySettings> | null } }>('admin/settings', staff)).data.runway });
  const [s, setS] = useState<RunwaySettings>({ title: 'Try the Look.', subtitle: 'Styled head to toe. Tap a pin to see the piece.', desktop_style: 'cinema', mobile_style: 'morph', panel_radius: 20 });
  useEffect(() => { if (q.data) setS((x) => ({ ...x, ...q.data })); }, [q.data]);
  const save = async () => { try { await api('admin/settings', { ...staff, method: 'PUT', body: { settings: { runway: s } } }); toast('Runway settings saved'); qc.invalidateQueries({ queryKey: ['looks'] }); } catch (e) { toast(errorMessage(e), 'error'); } };
  return (
    <div className="card space-y-3 p-3">
      <p className="px-1 text-sm font-semibold">Runway section</p>
      <Field label="Heading"><input className="input" value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} /></Field>
      <Field label="Subtitle"><input className="input" value={s.subtitle} onChange={(e) => setS({ ...s, subtitle: e.target.value })} /></Field>
      <Field label="Desktop style"><select className="input" value={s.desktop_style} onChange={(e) => setS({ ...s, desktop_style: e.target.value as RunwaySettings['desktop_style'] })}><option value="cinema">Catwalk cinema: line-up with enlarged front model</option><option value="queue">Classic queue</option></select></Field>
      <Field label="Mobile style"><select className="input" value={s.mobile_style} onChange={(e) => setS({ ...s, mobile_style: e.target.value as RunwaySettings['mobile_style'] })}><option value="morph">Line-up with morph: 2 models + peek of the next</option><option value="ring">3D ring: front model, neighbours at the edges</option><option value="queue">Classic queue</option></select></Field>
      <Field label={`Mobile product panel corner radius: ${s.panel_radius}px`}><input type="range" min={0} max={40} value={s.panel_radius} onChange={(e) => setS({ ...s, panel_radius: Number(e.target.value) })} className="w-full" /></Field>
      <button onClick={save} className="btn btn-outline w-full">Save runway settings</button>
    </div>
  );
}
