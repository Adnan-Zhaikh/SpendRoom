import { pool, fail, handle, UUID_RE } from '@/lib/db';
import { getAccess } from '@/lib/auth';
import { parseExpense } from '@/lib/expense';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  const month = new URL(req.url).searchParams.get('month') || '';
  if (!/^\d{4}-\d{2}$/.test(month)) return fail('month must be YYYY-MM');

  // deleted entries stay recoverable (undo) for one day, then are purged
  await pool.query("DELETE FROM expenses WHERE room_id=$1 AND deleted_at < now() - interval '1 day'", [a.id]);

  const [list, tags] = await Promise.all([
    pool.query(
      `SELECT id, amount::float8 AS amount, tag, note, who, to_char(spent_on,'YYYY-MM-DD') AS date,
              (receipt IS NOT NULL) AS has_receipt
         FROM expenses
        WHERE room_id=$1 AND deleted_at IS NULL
          AND spent_on >= $2::date AND spent_on < ($2::date + interval '1 month')
        ORDER BY spent_on DESC, created_at DESC`,
      [a.id, month + '-01']
    ),
    pool.query(
      `SELECT (array_agg(tag ORDER BY created_at DESC))[1] AS tag, count(*)::int AS n
         FROM expenses
        WHERE room_id=$1 AND deleted_at IS NULL AND spent_on >= current_date - 90
        GROUP BY lower(trim(tag)) ORDER BY n DESC LIMIT 8`,
      [a.id]
    ),
  ]);
  return Response.json({ expenses: list.rows, topTags: tags.rows });
});

export const POST = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  const b = await req.json().catch(() => null);
  if (!b) return fail('Invalid JSON');
  const p = parseExpense(b);
  if (p.error) return fail(p.error);
  const v = p.value;
  // Client-generated id makes retries from the offline queue safe (no duplicates)
  const clientId = UUID_RE.test(String(b.id || '')) ? b.id : null;
  const r = await pool.query(
    `INSERT INTO expenses (id, room_id, amount, tag, note, who, spent_on, receipt)
     VALUES (COALESCE($1::uuid, gen_random_uuid()), $2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO NOTHING RETURNING id`,
    [clientId, a.id, v.amount, v.tag, v.note, v.who, v.date, v.receipt || null]
  );
  return Response.json({ id: r.rows[0]?.id || clientId, duplicate: r.rowCount === 0 });
});
