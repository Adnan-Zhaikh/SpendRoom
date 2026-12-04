import { pool, fail } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function GET(_req, { params }) {
  const id = params.id.toUpperCase();
  if (!UUID_RE.test(params.eid)) return fail('Bad id');
  try {
    const r = await pool.query('SELECT receipt FROM expenses WHERE id=$1 AND room_id=$2', [params.eid, id]);
    const buf = r.rows[0]?.receipt;
    if (!buf) return fail('No receipt', 404);
    return new Response(buf, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' },
    });
  } catch (e) {
    console.error(e);
    return fail('Database error', 500);
  }
}
