'use client';
import { useEffect, useState } from 'react';
import { forgetRoom, saveRoom } from '@/lib/myrooms';

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const JSON_H = { 'Content-Type': 'application/json' };
const toU8 = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const ownerToken = (id) => { try { return localStorage.getItem('sr_owner_' + id); } catch { return null; } };

export default function RoomSettings({ id, info, setInfo, who, onDeleted }) {
  const base = `/api/rooms/${id}`;
  const [name, setName] = useState(info.name || '');
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [msg, setMsg] = useState('');
  const [remind, setRemind] = useState('checking');
  const owner = !!ownerToken(id);

  useEffect(() => {
    (async () => {
      if (!VAPID) return setRemind('nokey');
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setRemind('unsupported');
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return setRemind('nosw');
      if (Notification.permission === 'denied') return setRemind('denied');
      setRemind((await reg.pushManager.getSubscription()) ? 'on' : 'off');
    })().catch(() => setRemind('unsupported'));
  }, []);

  async function patch(body, okMsg) {
    const headers = { ...JSON_H };
    const o = ownerToken(id);
    if (o) headers['x-owner-token'] = o;
    try {
      const r = await fetch(base, { method: 'PATCH', headers, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg(d.error || 'Something went wrong');
      setInfo({ name: d.name, hasPin: d.hasPin });
      saveRoom({ id, name: d.name });
      setMsg(okMsg);
      return d;
    } catch { setMsg('You need a connection for this.'); }
  }

  async function changePin(remove) {
    const d = await patch({ pin: remove ? '' : newPin, currentPin: curPin }, remove ? 'PIN removed.' : 'PIN saved.');
    if (d) { setCurPin(''); setNewPin(''); }
  }

  async function toggleRemind() {
    setMsg('');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const existing = await reg.pushManager.getSubscription();
      if (remind === 'on') {
        if (existing) {
          await fetch(`${base}/push`, { method: 'DELETE', headers: JSON_H, body: JSON.stringify({ endpoint: existing.endpoint }) });
          await existing.unsubscribe();
        }
        return setRemind('off');
      }
      if ((await Notification.requestPermission()) !== 'granted') return setRemind('denied');
      const sub = existing || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toU8(VAPID) }));
      const r = await fetch(`${base}/push`, {
        method: 'POST', headers: JSON_H,
        body: JSON.stringify({ subscription: sub.toJSON(), who, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      if (!r.ok) throw new Error();
      setRemind('on');
    } catch { setMsg('Could not change the reminder. Try again.'); }
  }

  async function deleteRoom() {
    const typed = prompt(`This permanently deletes the room and all its expenses for everyone.\nType the room ID (${id}) to confirm.`);
    if (!typed || typed.trim().toUpperCase() !== id) return;
    const headers = {};
    const o = ownerToken(id);
    if (o) headers['x-owner-token'] = o;
    else if (info.hasPin) {
      const p = prompt('Enter the room PIN to confirm');
      if (!p) return;
      headers['x-pin'] = p;
    } else return setMsg('Only the device that created this room can delete it.');
    try {
      const r = await fetch(base, { method: 'DELETE', headers });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg(d.error || 'Could not delete the room');
      try { localStorage.removeItem('sr_owner_' + id); } catch {}
      forgetRoom(id);
      onDeleted();
    } catch { setMsg('You need a connection for this.'); }
  }

  const remindText = {
    checking: 'Checking…', on: 'On', off: 'Off',
    nokey: 'Not set up on the server yet', unsupported: 'Not supported in this browser',
    nosw: 'Available in the installed/deployed app', denied: 'Notifications are blocked in browser settings',
  }[remind];

  return (
    <div className="card space-y-5">
      <div>
        <h2 className="mb-2 font-semibold">Room name</h2>
        <div className="flex gap-2">
          <input className="inp" value={name} maxLength={40} placeholder="e.g. Family" onChange={(e) => setName(e.target.value)} />
          <button className="btn" onClick={() => patch({ name }, 'Name saved.')}>Save</button>
        </div>
      </div>

      <div>
        <h2 className="mb-1 font-semibold">Room PIN {info.hasPin ? '(on)' : '(off)'}</h2>
        <p className="mb-2 text-xs text-mut">
          {info.hasPin ? 'People need the PIN the first time they open this room on a device.'
            : owner ? 'Optional. Adds a 4–8 digit PIN on top of the room ID.' : 'Only the device that created the room can add a PIN.'}
        </p>
        {(info.hasPin || owner) && (
          <div className="flex flex-wrap gap-2">
            {info.hasPin && <input className="inp !w-36" type="password" inputMode="numeric" placeholder="Current PIN" value={curPin} onChange={(e) => setCurPin(e.target.value)} />}
            <input className="inp !w-36" type="password" inputMode="numeric" placeholder="New PIN" maxLength={8} value={newPin} onChange={(e) => setNewPin(e.target.value)} />
            <button className="btn" onClick={() => changePin(false)}>{info.hasPin ? 'Change' : 'Set PIN'}</button>
            {info.hasPin && <button className="btn" onClick={() => changePin(true)}>Remove</button>}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-1 font-semibold">Evening reminder</h2>
        <p className="mb-2 text-xs text-mut">A notification each evening if nothing has been logged in this room today. Status: {remindText}</p>
        {(remind === 'on' || remind === 'off') && (
          <button className="btn" onClick={toggleRemind}>{remind === 'on' ? 'Turn off' : 'Turn on'}</button>
        )}
      </div>

      <div>
        <h2 className="mb-1 font-semibold text-danger">Delete room</h2>
        <p className="mb-2 text-xs text-mut">Removes the room and every expense in it. {owner ? '' : info.hasPin ? 'You will need the PIN.' : 'Only the creator’s device can do this.'}</p>
        <button className="btn !text-danger" onClick={deleteRoom}>Delete this room</button>
      </div>

      {msg && <p className="text-sm text-mut">{msg}</p>}
    </div>
  );
}
