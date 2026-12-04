'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const TAGS = ['Food', 'Groceries', 'Rent', 'Transport', 'Bills', 'Shopping', 'Health', 'Entertainment', 'Education', 'Other'];

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
  if (!rows.length) return <p className="text-sm text-slate-500">No data yet.</p>;
  return rows.map(([k, v]) => (
    <div key={k} className="my-2 grid grid-cols-[90px_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate">{k}</span>
      <div className="h-3 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ width: `${(v / total) * 100}%` }} />
      </div>
      <span className="text-slate-300">{inr.format(v)} · {Math.round((v / total) * 100)}%</span>
    </div>
  ));
}

export default function Room() {
  const { id: rawId } = useParams();
  const id = String(rawId).toUpperCase();
  const router = useRouter();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ok | missing | error
  const [form, setForm] = useState({ amount: '', tag: '', note: '', date: todayStr(), who: '' });
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    try { setForm((f) => ({ ...f, who: localStorage.getItem('sr_name') || '' })); } catch {}
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/rooms/${id}/expenses?month=${month}`, { cache: 'no-store' });
      if (r.status === 404) return setStatus('missing');
      if (!r.ok) return setStatus('error');
      setItems((await r.json()).expenses);
      setStatus('ok');
    } catch { setStatus('error'); }
  }, [id, month]);

  useEffect(() => {
    load();
    const t = setInterval(load, 6000); // pick up family members' new entries
    return () => clearInterval(t);
  }, [load]);

  const { total, byTag, byWho } = useMemo(() => {
    const byTag = {}, byWho = {};
    let total = 0;
    for (const e of items) {
      total += e.amount;
      const t = e.tag.trim();
      byTag[t] = (byTag[t] || 0) + e.amount;
      byWho[e.who] = (byWho[e.who] || 0) + e.amount;
    }
    return { total, byTag, byWho };
  }, [items]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function pick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setReceipt(await shrink(file)); } catch { setErr('Could not read that image'); }
  }

  async function add(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      try { localStorage.setItem('sr_name', form.who); } catch {}
      const r = await fetch(`/api/rooms/${id}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, receipt }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setForm((f) => ({ ...f, amount: '', note: '' }));
      setReceipt(null);
      e.target.reset?.();
      await load();
    } catch (ex) { setErr(ex.message || 'Could not save'); }
    setBusy(false);
  }

  async function del(eid) {
    if (!confirm('Delete this expense?')) return;
    await fetch(`/api/rooms/${id}/expenses/${eid}`, { method: 'DELETE' });
    load();
  }

  async function copy() {
    try { await navigator.clipboard.writeText(id); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }

  if (status === 'missing')
    return (
      <div className="card space-y-3">
        <p>Room <b>{id}</b> was not found.</p>
        <button className="btn" onClick={() => router.push('/')}>Back</button>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Expenses</h1>
          <span className="text-sm text-slate-400">Room </span>
          <span className="rounded-lg bg-emerald-400/15 px-2 py-1 font-mono font-bold tracking-wider text-emerald-300">{id}</span>
          <button className="ml-2 text-xs text-slate-400 underline" onClick={copy}>{copied ? 'Copied' : 'Copy ID'}</button>
        </div>
        <button className="btn" onClick={() => router.push('/')}>Leave</button>
      </div>

      {status === 'error' && <p className="text-sm text-rose-400">Could not reach the server. Retrying…</p>}

      <form onSubmit={add} className="card space-y-3">
        <h2 className="font-semibold">Add expense</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="inp" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Amount (₹)" required value={form.amount} onChange={set('amount')} />
          <input className="inp" list="tags" placeholder="Tag (e.g. Food)" required value={form.tag} onChange={set('tag')} />
          <datalist id="tags">{TAGS.map((t) => <option key={t} value={t} />)}</datalist>
          <input className="inp" placeholder="Note (optional)" maxLength={120} value={form.note} onChange={set('note')} />
          <input className="inp" type="date" required value={form.date} onChange={set('date')} />
          <input className="inp" placeholder="Your name" maxLength={30} required value={form.who} onChange={set('who')} />
          <label className="inp cursor-pointer text-slate-400">
            {receipt ? 'Receipt attached ✓' : 'Attach receipt photo (optional)'}
            <input type="file" accept="image/*" className="hidden" onChange={pick} />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-p" disabled={busy}>{busy ? 'Saving…' : 'Add expense'}</button>
          {receipt && <button type="button" className="text-xs text-slate-400 underline" onClick={() => setReceipt(null)}>Remove receipt</button>}
          {err && <span className="text-sm text-rose-400">{err}</span>}
        </div>
      </form>

      <div className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Dashboard</h2>
          <input className="inp !w-auto" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <p className="mt-4 text-sm text-slate-400">Total spent</p>
        <p className="text-4xl font-bold">{inr.format(total)}</p>
        <p className="text-sm text-slate-500">{items.length} expense{items.length === 1 ? '' : 's'} this month</p>
        <h3 className="mb-1 mt-5 text-sm font-semibold">Where the money goes</h3>
        <Bars data={byTag} total={total || 1} />
        <h3 className="mb-1 mt-5 text-sm font-semibold">Who spent</h3>
        <Bars data={byWho} total={total || 1} />
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">Entries</h2>
        {!items.length && <p className="text-sm text-slate-500">Nothing logged for this month.</p>}
        {items.map((e) => (
          <div key={e.id} className="flex items-start justify-between gap-3 border-t border-white/10 py-3 first:border-0">
            <div className="min-w-0">
              <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">{e.tag}</span>
              <span className="ml-2 text-sm">{e.note}</span>
              <div className="text-xs text-slate-500">{e.date} · {e.who}</div>
              {e.has_receipt && <button className="mt-1 text-xs text-cyan-300 underline" onClick={() => setViewing(`/api/rooms/${id}/expenses/${e.id}/receipt`)}>View receipt</button>}
            </div>
            <div className="text-right">
              <div className="font-semibold">{inr.format(e.amount)}</div>
              <button className="text-xs text-rose-400" onClick={() => del(e.id)}>Delete</button>
            </div>
          </div>
        ))}
      </div>

      {viewing && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/80 p-4" onClick={() => setViewing(null)}>
          <img src={viewing} alt="Receipt" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}
    </div>
  );
}
