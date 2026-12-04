import { fail, handle } from '@/lib/db';
import { getAccess, tryPin, setAccessCookie } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error && a.error.status === 404) return a.error;
  const room = a.room;
  if (!room.pin_hash) return Response.json({ ok: true });
  const b = await req.json().catch(() => ({}));
  const t = await tryPin(room, String(b.pin || ''));
  if (t.locked) return fail('Too many attempts. Try again in 15 minutes.', 429);
  if (!t.ok) return fail(`Wrong PIN. ${t.left} attempt${t.left === 1 ? '' : 's'} left.`, 401);
  setAccessCookie(room.id, room.pin_hash);
  return Response.json({ ok: true });
});
