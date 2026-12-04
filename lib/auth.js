import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { pool, ensureSchema, ROOM_RE, fail } from './db';

const secret = () =>
  process.env.APP_SECRET || createHash('sha256').update('spendroom:' + (process.env.DATABASE_URL || '')).digest('hex');
const eq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const mac = (id, fp, exp) => createHmac('sha256', secret()).update(`${id}.${fp}.${exp}`).digest('hex');

export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
export const validPin = (p) => /^\d{4,8}$/.test(String(p || ''));

export function pinFields(pin) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(pin, salt, 32).toString('hex') };
}

// Browser keeps a signed cookie after the PIN is entered once (valid ~6 months,
// and invalidated automatically if the PIN changes).
export function setAccessCookie(id, pinHash) {
  const exp = Date.now() + 180 * 864e5;
  cookies().set('sr_' + id, `${exp}.${mac(id, pinHash.slice(0, 12), exp)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 180 * 86400,
  });
}

function cookieOk(id, room) {
  const v = cookies().get('sr_' + id)?.value;
  if (!v) return false;
  const [exp, m] = v.split('.');
  return Number(exp) > Date.now() && eq(m || '', mac(id, room.pin_hash.slice(0, 12), exp));
}

export const ownerOk = (room, token) => !!(token && room.owner_hash && eq(sha(token), room.owner_hash));

// Returns { id, room } on success, or { error: Response } (404 unknown room, 401 PIN needed)
export async function getAccess(rawId) {
  await ensureSchema();
  const id = String(rawId).toUpperCase();
  if (!ROOM_RE.test(id)) return { error: fail('Room not found', 404) };
  const { rows } = await pool.query(
    'SELECT id, name, pin_hash, pin_salt, pin_fails, pin_locked_until, owner_hash FROM rooms WHERE id=$1', [id]);
  const room = rows[0];
  if (!room) return { error: fail('Room not found', 404) };
  if (!room.pin_hash || cookieOk(id, room)) return { id, room };
  return { id, room, error: fail('PIN required', 401) };
}

// Checks a PIN with lockout: 5 wrong guesses lock PIN entry for 15 minutes.
// People who already have the access cookie are not affected by the lock.
export async function tryPin(room, pin) {
  if (room.pin_locked_until && new Date(room.pin_locked_until) > new Date()) return { locked: true };
  const ok = eq(scryptSync(String(pin), room.pin_salt, 32).toString('hex'), room.pin_hash);
  if (ok) {
    if (room.pin_fails) await pool.query('UPDATE rooms SET pin_fails=0, pin_locked_until=NULL WHERE id=$1', [room.id]);
    return { ok: true };
  }
  const fails = room.pin_fails + 1;
  if (fails >= 5)
    await pool.query("UPDATE rooms SET pin_fails=0, pin_locked_until=now()+interval '15 minutes' WHERE id=$1", [room.id]);
  else await pool.query('UPDATE rooms SET pin_fails=$2 WHERE id=$1', [room.id, fails]);
  return { ok: false, left: Math.max(0, 5 - fails) };
}
