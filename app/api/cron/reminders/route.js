import webpush from 'web-push';
import { pool, ensureSchema, fail, handle } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Called once a day by Vercel Cron (see vercel.json). Vercel sends
// "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set.
export const GET = handle(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return fail('Unauthorized', 401);
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return fail('VAPID keys are not set', 500);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', pub, priv);

  await ensureSchema();
  const subs = (await pool.query('SELECT * FROM push_subs')).rows;
  let sent = 0, skipped = 0, removed = 0;
  for (const s of subs) {
    try {
      // Skip if anyone has already logged something in this room today (in the subscriber's timezone)
      const q = await pool.query(
        `SELECT EXISTS (SELECT 1 FROM expenses WHERE room_id=$1 AND deleted_at IS NULL
           AND created_at >= (date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2)) AS done`,
        [s.room_id, s.tz]
      );
      if (q.rows[0].done) { skipped++; continue; }
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: 'SpendRoom', body: 'Anything to log from today? It only takes a few seconds.', url: `/room/${s.room_id}?add=1` })
      );
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {
        await pool.query('DELETE FROM push_subs WHERE endpoint=$1', [s.endpoint]);
        removed++;
      } else console.error('push failed:', e.message);
    }
  }
  return Response.json({ sent, skipped, removed });
});
