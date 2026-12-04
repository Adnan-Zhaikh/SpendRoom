import { pool, fail } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function DELETE(_req, { params }) {
  const id = params.id.toUpperCase();
  if (!UUID_RE.test(params.eid)) return fail('Bad id');
  try {
    const r = await pool.query('DELETE FROM expenses WHERE id=$1 AND room_id=$2', [params.eid, id]);
    return r.rowCount ? Response.json({ ok: true }) : fail('Not found', 404);
  } catch (e) {
    console.error(e);
    return fail('Database error', 500);
  }
}
