import { pool, fail, handle, UUID_RE } from '@/lib/db';
import { getAccess } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = handle(async (_req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  if (!UUID_RE.test(params.eid)) return fail('Bad id');
  const r = await pool.query(
    'SELECT receipt FROM expenses WHERE id=$1 AND room_id=$2 AND deleted_at IS NULL', [params.eid, a.id]);
  const buf = r.rows[0]?.receipt;
  if (!buf) return fail('No receipt', 404);
  return new Response(buf, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
});
