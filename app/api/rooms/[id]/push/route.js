import { pool, fail, handle } from '@/lib/db';
import { getAccess } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  const b = await req.json().catch(() => null);
  const sub = b?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return fail('Bad subscription');
  let tz = 'Asia/Kolkata';
  if (typeof b.tz === 'string') { try { new Intl.DateTimeFormat('en', { timeZone: b.tz }); tz = b.tz; } catch {} }
  await pool.query(
    `INSERT INTO push_subs (endpoint, room_id, who, tz, p256dh, auth) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (endpoint) DO UPDATE SET room_id=$2, who=$3, tz=$4, p256dh=$5, auth=$6`,
    [sub.endpoint, a.id, String(b.who || '').slice(0, 30), tz, sub.keys.p256dh, sub.keys.auth]
  );
  return Response.json({ ok: true });
});

export const DELETE = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  const b = await req.json().catch(() => ({}));
  await pool.query('DELETE FROM push_subs WHERE endpoint=$1 AND room_id=$2', [String(b.endpoint || ''), a.id]);
  return Response.json({ ok: true });
});
