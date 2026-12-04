'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function create() {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/rooms', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      router.push('/room/' + d.id);
    } catch (e) {
      setErr(e.message || 'Could not create room');
      setBusy(false);
    }
  }

  function join(e) {
    e.preventDefault();
    const id = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (id.length < 6) return setErr('Enter a valid room ID');
    router.push('/room/' + id);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="bg-gradient-to-r from-emerald-300 to-cyan-300 bg-clip-text text-4xl font-bold text-transparent">SpendRoom</h1>
        <p className="mt-2 text-slate-400">Track monthly spending by tag. Share one room with your family using a room ID.</p>
      </div>

      <form onSubmit={join} className="card space-y-3">
        <h2 className="font-semibold">Join a room</h2>
        <div className="flex gap-2">
          <input className="inp" placeholder="Room ID" value={code} maxLength={12} onChange={(e) => setCode(e.target.value)} />
          <button className="btn-p">Join</button>
        </div>
      </form>

      <div className="card space-y-3">
        <h2 className="font-semibold">New here?</h2>
        <button className="btn-p" onClick={create} disabled={busy}>{busy ? 'Creating…' : 'Create a new room'}</button>
        <p className="text-xs text-slate-400">Only expenses are stored: amount, tag, note, date, the name you type, and an optional receipt photo.</p>
      </div>
      {err && <p className="text-sm text-rose-400">{err}</p>}
    </div>
  );
}
