import { pool, fail, handle } from '@/lib/db';
import { getAccess, tryPin, ownerOk, pinFields, validPin, setAccessCookie } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = handle(async (_req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error && a.error.status === 404) return a.error;
  return Response.json({ hasPin: !!a.room.pin_hash, authed: !a.error, name: a.error ? '' : a.room.name });
});

export const PATCH = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  const b = await req.json().catch(() => null);
  if (!b) return fail('Invalid JSON');
  const room = a.room;

  if (typeof b.name === 'string')
    await pool.query('UPDATE rooms SET name=$2 WHERE id=$1', [a.id, b.name.trim().slice(0, 40)]);

  if (b.pin !== undefined) {
    if (room.pin_hash) {
      const t = await tryPin(room, String(b.currentPin || ''));
      if (t.locked) return fail('Too many attempts. Try again in 15 minutes.', 429);
      if (!t.ok) return fail('Current PIN is wrong');
    } else if (!ownerOk(room, req.headers.get('x-owner-token'))) {
      return fail('Only the device that created this room can set a PIN', 403);
    }
    if (b.pin === '') {
      await pool.query('UPDATE rooms SET pin_hash=NULL, pin_salt=NULL, pin_fails=0, pin_locked_until=NULL WHERE id=$1', [a.id]);
    } else {
      if (!validPin(b.pin)) return fail('PIN must be 4–8 digits');
      const { salt, hash } = pinFields(String(b.pin));
      await pool.query('UPDATE rooms SET pin_hash=$2, pin_salt=$3, pin_fails=0, pin_locked_until=NULL WHERE id=$1', [a.id, hash, salt]);
      setAccessCookie(a.id, hash);
    }
  }
  const r = (await pool.query('SELECT name, pin_hash FROM rooms WHERE id=$1', [a.id])).rows[0];
  return Response.json({ name: r.name, hasPin: !!r.pin_hash });
});

// Deleting a room needs the creator's token, or the room PIN
export const DELETE = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error && a.error.status === 404) return a.error;
  const room = a.room;
  let ok = ownerOk(room, req.headers.get('x-owner-token'));
  const pin = req.headers.get('x-pin');
  if (!ok && room.pin_hash && pin) {
    const t = await tryPin(room, pin);
    if (t.locked) return fail('Too many attempts. Try again in 15 minutes.', 429);
    ok = !!t.ok;
  }
  if (!ok) return fail('Not allowed', 403);
  await pool.query('DELETE FROM rooms WHERE id=$1', [room.id]);
  return Response.json({ ok: true });
});
