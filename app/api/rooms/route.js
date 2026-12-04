import { randomBytes } from 'crypto';
import { pool, ensureSchema, newRoomId, fail, handle } from '@/lib/db';
import { pinFields, sha, validPin, setAccessCookie } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req) => {
  if (!process.env.DATABASE_URL) return fail('DATABASE_URL is not set', 500);
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || '').trim().slice(0, 40);
  const pin = b.pin ? String(b.pin) : '';
  if (pin && !validPin(pin)) return fail('PIN must be 4–8 digits');

  await ensureSchema();
  const id = newRoomId();
  const ownerToken = randomBytes(16).toString('hex'); // stays on the creator's device
  let hash = null, salt = null;
  if (pin) ({ hash, salt } = pinFields(pin));
  await pool.query(
    'INSERT INTO rooms (id, name, pin_hash, pin_salt, owner_hash) VALUES ($1,$2,$3,$4,$5)',
    [id, name, hash, salt, sha(ownerToken)]
  );
  if (hash) setAccessCookie(id, hash);
  return Response.json({ id, ownerToken });
});
