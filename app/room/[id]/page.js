'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { outbox } from '@/lib/outbox';
import { saveRoom } from '@/lib/myrooms';
import RoomSettings from '../../components/RoomSettings';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const DEFAULT_TAGS = ['Food', 'Groceries', 'Rent', 'Transport', 'Bills', 'Shopping', 'Health', 'Entertainment', 'Education', 'Other'];
const JSON_H = { 'Content-Type': 'application/json' };

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 3) | 8).toString(16);
      });

async function api(path, opts = {}, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(path, { ...opts, signal: ctl.signal, cache: 'no-store' }); }
  finally { clearTimeout(t); }
}

async function shrink(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

function Bars({ data, total }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="text-sm text-mut">No data yet.</p>;
  return rows.map(([k, v]) => (
    <div key={k} className="my-2 grid grid-cols-[90px_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate">{k}</span>
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${(v / total) * 100}%` }} />
      </div>
      <span className="text-mut">{inr.format(v)} · {Math.round((v / total) * 100)}%</span>
    </div>
  ));
}

export default function Room() {
  const { id: rawId } = useParams();
  const id = String(rawId).toUpperCase();
  const router = useRouter();
  const base = `/api/rooms/${id}`;

  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState([]);
  const [topTags, setTopTags] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ok | offline | pin | missing
  const [info, setInfo] = useState({ name: '', hasPin: false });
  const [form, setForm] = useState({ amount: '', tag: '', note: '', date: todayStr(), who: '' });
  const [receipt, setReceipt] = useState(null);
  const [editing, setEditing] = useState(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pin, setPin] = useState('');
  const [pinErr, setPinErr] = useState('');
  const amountRef = useRef(null), dashRef = useRef(null), formRef = useRef(null);
  const flushing = useRef(false), shortcutDone = useRef(false);

  // remember last person and last tag
  useEffect(() => {
    try {
      setForm((f) => ({ ...f, who: localStorage.getItem('sr_name') || '', tag: localStorage.getItem('sr_tag_' + id) || '' }));
    } catch {}
  }, [id]);

  const refreshPending = useCallback(async () => {
    try { setPending((await outbox.all()).filter((x) => x.roomId === id)); } catch {}
  }, [id]);

  const init = useCallback(async () => {
    try {
      const r = await api(base);
      if (r.status === 404) return setStatus('missing');
      const d = await r.json();
      setInfo({ name: d.name || '', hasPin: d.hasPin });
      if (d.hasPin && !d.authed) return setStatus('pin');
      saveRoom({ id, name: d.name || '' });
    } catch {}
  }, [base, id]);
  useEffect(() => { init(); }, [init]);

  const load = useCallback(async () => {
    try {
      const r = await api(`${base}/expenses?month=${month}`);
      if (r.status === 401) return setStatus('pin');
      if (r.status === 404) return setStatus('missing');
      if (!r.ok) return setStatus((s) => (s === 'loading' ? 'offline' : s));
      const d = await r.json();
      setItems(d.expenses); setTopTags(d.topTags || []); setStatus('ok');
      try { localStorage.setItem(`sr_cache_${id}_${month}`, JSON.stringify(d)); } catch {}
    } catch {
      setStatus((s) => (s === 'pin' || s === 'missing' ? s : 'offline'));
      try {
        const c = JSON.parse(localStorage.getItem(`sr_cache_${id}_${month}`) || 'null');
        setItems(c ? c.expenses : []); setTopTags(c ? c.topTags || [] : []);
      } catch { setItems([]); }
    }
  }, [base, id, month]);

  // Sends one queued/new expense. Returns 'ok' | 'queue' | { rejected }
  const post = useCallback(async (item) => {
    try {
      const r = await api(`${base}/expenses`, { method: 'POST', headers: JSON_H, body: JSON.stringify(item) }, 15000);
      if (r.ok) return 'ok';
      if (r.status === 401) { setStatus('pin'); return 'queue'; }
      if (r.status < 500) { const d = await r.json().catch(() => ({})); return { rejected: d.error || 'Rejected' }; }
      return 'queue';
    } catch { return 'queue'; }
  }, [base]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const all = (await outbox.all()).filter((x) => x.roomId === id);
      for (const it of all) {
        const r = await post(it);
        if (r === 'ok' || r?.rejected) await outbox.remove(it.id); else break;
      }
    } catch {} finally { flushing.current = false; refreshPending(); }
  }, [id, post, refreshPending]);

  // Poll for family members' entries and sync the offline queue
  const blocked = status === 'pin' || status === 'missing';
  useEffect(() => {
    if (blocked) return;
    refreshPending();
    flush().then(load);
    const tick = () => { if (document.visibilityState === 'visible') flush().then(load); };
    const t = setInterval(tick, 6000);
    window.addEventListener('online', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [blocked, load, flush, refreshPending]);

  // Home-screen shortcuts: ?add=1 focuses the amount, ?view=month jumps to the dashboard
  useEffect(() => {
    if (shortcutDone.current || !(status === 'ok' || status === 'offline')) return;
    shortcutDone.current = true;
    const q = new URLSearchParams(location.search);
    if (q.get('add')) setTimeout(() => amountRef.current?.focus(), 150);
    if (q.get('view') === 'month') setTimeout(() => dashRef.current?.scrollIntoView({ behavior: 'smooth' }), 150);
  }, [status]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Server entries plus anything still waiting in the offline queue
  const list = useMemo(() => {
    const ids = new Set(items.map((i) => i.id));
    const pend = pending
      .filter((p) => !ids.has(p.id) && p.date.startsWith(month))
      .map((p) => ({ ...p, pending: true, has_receipt: !!p.receipt }));
    return [...pend, ...items].sort((a, b) => b.date.localeCompare(a.date));
  }, [items, pending, month]);

  const { total, byTag, byWho } = useMemo(() => {
    const byTag = {}, byWho = {};
    let total = 0;
    for (const e of list) {
      total += e.amount;
      const t = e.tag.trim();
      byTag[t] = (byTag[t] || 0) + e.amount;
      byWho[e.who] = (byWho[e.who] || 0) + e.amount;
    }
    return { total, byTag, byWho };
  }, [list]);

  // one-tap chips: this room's most-used tags first, then the defaults
  const chips = useMemo(() => {
    const seen = new Set(), out = [];
    for (const t of [...topTags.map((x) => x.tag), ...DEFAULT_TAGS]) {
      const k = t.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(t); }
    }
    return out.slice(0, 10);
  }, [topTags]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function resetForm() {
    setForm((f) => ({ ...f, amount: '', note: '', date: todayStr() }));
    setReceipt(null); setRemoveReceipt(false); setEditing(null);
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setReceipt(await shrink(file)); } catch { setErr('Could not read that image'); }
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    const p = { amount: Number(form.amount), tag: form.tag.trim(), note: form.note.trim(), who: form.who.trim() || 'Someone', date: form.date };
    if (!(p.amount > 0) || !p.tag) return setErr('Amount and tag are required');
    try { localStorage.setItem('sr_name', p.who); localStorage.setItem('sr_tag_' + id, p.tag); } catch {}
    setBusy(true);
    if (editing) {
      try {
        const r = await api(`${base}/expenses/${editing.id}`, {
          method: 'PATCH', headers: JSON_H, body: JSON.stringify({ ...p, receipt: receipt || undefined, removeReceipt }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Could not save');
        resetForm(); await load();
        setToast({ msg: 'Changes saved' });
      } catch (ex) {
        setErr(ex.name === 'AbortError' || ex.message === 'Failed to fetch' ? 'Editing needs a connection.' : ex.message);
      }
    } else {
      const item = { id: uid(), roomId: id, ...p, receipt };
      const r = await post(item);
      if (r?.rejected) setErr(r.rejected);
      else {
        if (r === 'queue') {
          try { await outbox.add(item); await refreshPending(); setToast({ msg: 'Saved on this device. It will sync when you’re online.' }); }
          catch { setErr('Could not save. Check your connection and try again.'); setBusy(false); return; }
        } else load();
        setForm((f) => ({ ...f, amount: '', note: '' }));
        setReceipt(null);
        amountRef.current?.focus();
      }
    }
    setBusy(false);
  }

  function startEdit(it) {
    setEditing(it); setReceipt(null); setRemoveReceipt(false); setErr('');
    setForm({ amount: String(it.amount), tag: it.tag, note: it.note || '', date: it.date, who: it.who });
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  function cancelEdit() {
    resetForm();
    try { setForm((f) => ({ ...f, tag: localStorage.getItem('sr_tag_' + id) || '' })); } catch {}
  }

  async function del(it) {
    if (it.pending) { await outbox.remove(it.id); return refreshPending(); }
    try {
      const r = await api(`${base}/expenses/${it.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error();
    } catch { return setToast({ msg: 'Could not delete. Deleting needs a connection.' }); }
    if (editing?.id === it.id) cancelEdit();
    await load();
    setToast({
      msg: 'Expense deleted',
      undo: async () => {
        setToast(null);
        await api(`${base}/expenses/${it.id}`, { method: 'PATCH', headers: JSON_H, body: JSON.stringify({ restore: true }) }).catch(() => {});
        load();
      },
    });
  }

  async function unlock(e) {
    e.preventDefault();
    setPinErr('');
    const r = await api(`${base}/auth`, { method: 'POST', headers: JSON_H, body: JSON.stringify({ pin }) }).catch(() => null);
    if (!r) return setPinErr('No connection.');
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setPinErr(d.error || 'Wrong PIN');
    setPin(''); setStatus('loading'); init();
  }

  function leave() {
    try { localStorage.removeItem('sr_room'); } catch {}
    router.push('/');
  }

  async function copy() {
    try { await navigator.clipboard.writeText(id); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }

  if (status === 'missing')
    return (
      <div className="card space-y-3">
        <p>Room <b>{id}</b> was not found. It may have been deleted, or the ID is wrong.</p>
        <button className="btn" onClick={leave}>Back</button>
      </div>
    );

  if (status === 'pin')
    return (
      <form onSubmit={unlock} className="card space-y-3">
        <h1 className="text-xl font-bold">Enter room PIN</h1>
        <p className="text-sm text-mut">Room <span className="font-mono">{id}</span> is protected. You only need to do this once per device.</p>
        <input className="inp" type="password" inputMode="numeric" autoFocus placeholder="PIN" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value)} />
        {pinErr && <p className="text-sm text-danger">{pinErr}</p>}
        <div className="flex gap-2"><button className="btn-p">Unlock</button><button type="button" className="btn" onClick={leave}>Back</button></div>
      </form>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{info.name || 'Expenses'}</h1>
          <span className="text-sm text-mut">Room </span>
          <span className="rounded-lg bg-soft px-2 py-1 font-mono font-bold tracking-wider text-accent">{id}</span>
          <button className="ml-2 text-xs text-mut underline" onClick={copy}>{copied ? 'Copied' : 'Copy ID'}</button>
          {info.hasPin && <span className="ml-2 text-xs text-mut">🔒 PIN</span>}
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setShowSettings((s) => !s)}>Settings</button>
          <button className="btn" onClick={leave}>Leave</button>
        </div>
      </div>

      {showSettings && (
        <RoomSettings id={id} info={info} setInfo={setInfo} who={form.who} onDeleted={leave} />
      )}

      {status === 'offline' && (
        <p className="rounded-xl bg-soft px-3 py-2 text-sm">You’re offline. New expenses are saved on this device and sync automatically.</p>
      )}
      {pending.length > 0 && (
        <p className="flex items-center justify-between gap-2 rounded-xl bg-soft px-3 py-2 text-sm">
          <span>{pending.length} expense{pending.length > 1 ? 's' : ''} waiting to sync</span>
          <button className="underline" onClick={() => flush().then(load)}>Sync now</button>
        </p>
      )}

      <form ref={formRef} onSubmit={submit} className="card space-y-3">
        <h2 className="font-semibold">{editing ? 'Edit expense' : 'Add expense'}</h2>
        <div className="flex flex-wrap gap-2">
          {chips.map((t) => (
            <button
              type="button" key={t}
              onClick={() => setForm((f) => ({ ...f, tag: t }))}
              className={`rounded-full border px-3 py-1 text-sm ${form.tag.trim().toLowerCase() === t.toLowerCase() ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-card text-ink'}`}
            >{t}</button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input ref={amountRef} className="inp" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Amount (₹)" required value={form.amount} onChange={set('amount')} />
          <input className="inp" placeholder="Tag (tap one above or type your own)" required maxLength={30} value={form.tag} onChange={set('tag')} />
          <input className="inp" placeholder="Note (optional)" maxLength={120} value={form.note} onChange={set('note')} />
          <input className="inp" type="date" required value={form.date} onChange={set('date')} />
          <input className="inp" placeholder="Your name" maxLength={30} required value={form.who} onChange={set('who')} />
          <label className="inp cursor-pointer text-mut">
            {receipt ? 'New receipt attached ✓' : editing?.has_receipt && !removeReceipt ? 'Replace receipt photo' : 'Attach receipt photo (optional)'}
            <input type="file" accept="image/*" className="hidden" onChange={pick} />
          </label>
        </div>
        {editing?.has_receipt && !receipt && (
          <label className="flex items-center gap-2 text-sm text-mut">
            <input type="checkbox" checked={removeReceipt} onChange={(e) => setRemoveReceipt(e.target.checked)} /> Remove the current receipt
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-p" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}</button>
          {editing && <button type="button" className="btn" onClick={cancelEdit}>Cancel</button>}
          {receipt && !editing && <button type="button" className="text-xs text-mut underline" onClick={() => setReceipt(null)}>Remove receipt</button>}
          {err && <span className="text-sm text-danger">{err}</span>}
        </div>
      </form>

      <div ref={dashRef} className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Dashboard</h2>
          <input className="inp !w-auto" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <p className="mt-4 text-sm text-mut">Total spent</p>
        <p className="text-4xl font-bold">{inr.format(total)}</p>
        <p className="text-sm text-mut">{list.length} expense{list.length === 1 ? '' : 's'} this month</p>
        <h3 className="mb-1 mt-5 text-sm font-semibold">Where the money goes</h3>
        <Bars data={byTag} total={total || 1} />
        <h3 className="mb-1 mt-5 text-sm font-semibold">Who spent</h3>
        <Bars data={byWho} total={total || 1} />
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">Entries</h2>
        {!list.length && <p className="text-sm text-mut">Nothing logged for this month.</p>}
        {list.map((e) => (
          <div key={e.id} className="flex items-start justify-between gap-3 border-t border-line py-3 first:border-0">
            <div className="min-w-0">
              <span className="rounded-full bg-soft px-2 py-0.5 text-xs font-semibold text-accent">{e.tag}</span>
              {e.pending && <span className="ml-2 text-xs text-mut">⏳ not synced</span>}
              <span className="ml-2 text-sm">{e.note}</span>
              <div className="text-xs text-mut">{e.date} · {e.who}</div>
              {e.has_receipt && !e.pending && (
                <button className="mt-1 text-xs text-accent underline" onClick={() => setViewing(`${base}/expenses/${e.id}/receipt`)}>View receipt</button>
              )}
              {e.has_receipt && e.pending && <span className="mt-1 block text-xs text-mut">Receipt attached</span>}
            </div>
            <div className="text-right">
              <div className="font-semibold">{inr.format(e.amount)}</div>
              {!e.pending && <button className="mr-3 text-xs text-accent" onClick={() => startEdit(e)}>Edit</button>}
              <button className="text-xs text-danger" onClick={() => del(e)}>Delete</button>
            </div>
          </div>
        ))}
      </div>

      {viewing && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/80 p-4" onClick={() => setViewing(null)}>
          <img src={viewing} alt="Receipt" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-0 bottom-4 z-20 mx-auto flex w-fit max-w-[92vw] items-center gap-4 rounded-xl border border-line bg-card px-4 py-3 text-sm shadow-lg" style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
          <span>{toast.msg}</span>
          {toast.undo && <button className="font-semibold text-accent" onClick={toast.undo}>Undo</button>}
        </div>
      )}
    </div>
  );
}
