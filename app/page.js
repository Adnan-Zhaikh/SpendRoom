'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getRooms, saveRoom, forgetRoom } from '@/lib/myrooms';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rooms, setRooms] = useState([]);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    // Reopen the last room (keeps ?add=1 / ?view=month from home-screen shortcuts)
    try {
      const last = localStorage.getItem('sr_room');
      if (last) { setOpening(true); location.replace('/room/' + last + location.search); return; }
    } catch {}
    setRooms(getRooms());
  }, []);

  async function create(e) {
    e.preventDefault();
    if (pin && !/^\d{4,8}$/.test(pin)) return setErr('PIN must be 4–8 digits');
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, pin }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      try { localStorage.setItem('sr_owner_' + d.id, d.ownerToken); } catch {}
      saveRoom({ id: d.id, name });
      router.push('/room/' + d.id);
    } catch (ex) {
      setErr(ex.message || 'Could not create room');
      setBusy(false);
    }
  }

  function join(e) {
    e.preventDefault();
    const id = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (id.length < 6) return setErr('Enter a valid room ID');
    router.push('/room/' + id);
  }

  if (opening) return <p className="text-mut">Opening your room…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-4xl font-bold">SpendRoom</h1>
        <p className="mt-2 text-mut">Track monthly spending by tag. Share one room with your family using a room ID.</p>
      </div>

      {rooms.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-semibold">My rooms</h2>
          {rooms.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 border-t border-line py-2 first:border-0">
              <button className="min-w-0 truncate text-left" onClick={() => router.push('/room/' + r.id)}>
                <span className="font-medium">{r.name || 'Room'}</span>{' '}
                <span className="font-mono text-xs text-mut">{r.id}</span>
              </button>
              <button className="text-xs text-mut underline" onClick={() => { forgetRoom(r.id); setRooms(getRooms()); }}>Remove</button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={join} className="card space-y-3">
        <h2 className="font-semibold">Join a room</h2>
        <div className="flex gap-2">
          <input className="inp" placeholder="Room ID" value={code} maxLength={12} onChange={(e) => setCode(e.target.value)} />
          <button className="btn-p">Join</button>
        </div>
      </form>

      <form onSubmit={create} className="card space-y-3">
        <h2 className="font-semibold">Create a new room</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="inp" placeholder="Room name (optional)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <input className="inp" type="password" inputMode="numeric" placeholder="PIN, 4–8 digits (optional)" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value)} />
        </div>
        <button className="btn-p" disabled={busy}>{busy ? 'Creating…' : 'Create room'}</button>
        <p className="text-xs text-mut">Only expenses are stored: amount, tag, note, date, the name you type, and an optional receipt photo.</p>
      </form>
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  );
}
