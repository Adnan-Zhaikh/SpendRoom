import { pool, ensureSchema, roomExists, fail } from '@/lib/db';

export const dynamic = 'force-dynamic';

const MAX_RECEIPT = 700 * 1024; // bytes after decoding

export async function GET(req, { params }) {
  const id = params.id.toUpperCase();
  const month = new URL(req.url).searchParams.get('month') || '';
  if (!/^\d{4}-\d{2}$/.test(month)) return fail('month must be YYYY-MM');
  try {
    await ensureSchema();
    if (!(await roomExists(id))) return fail('Room not found', 404);
    const r = await pool.query(
      `SELECT id, amount::float8 AS amount, tag, note, who,
              to_char(spent_on,'YYYY-MM-DD') AS date,
              (receipt IS NOT NULL) AS has_receipt
         FROM expenses
        WHERE room_id=$1
          AND spent_on >= $2::date
          AND spent_on <  ($2::date + interval '1 month')
        ORDER BY spent_on DESC, created_at DESC`,
      [id, month + '-01']
    );
    return Response.json({ expenses: r.rows });
  } catch (e) {
    console.error(e);
    return fail('Database error', 500);
  }
}

export async function POST(req, { params }) {
  const id = params.id.toUpperCase();
  let b;
  try { b = await req.json(); } catch { return fail('Invalid JSON'); }

  const amount = Number(b.amount);
  const tag = String(b.tag || '').trim().slice(0, 30);
  const note = String(b.note || '').trim().slice(0, 120);
  const who = String(b.who || '').trim().slice(0, 30) || 'Someone';
  const date = String(b.date || '');
  if (!(amount > 0) || amount > 1e9) return fail('Enter a valid amount');
  if (!tag) return fail('Tag is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Invalid date');

  let receipt = null;
  if (b.receipt) {
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(b.receipt);
    if (!m) return fail('Receipt must be a JPEG image');
    receipt = Buffer.from(m[1], 'base64');
    if (receipt.length > MAX_RECEIPT) return fail('Receipt image too large');
  }

  try {
    await ensureSchema();
    if (!(await roomExists(id))) return fail('Room not found', 404);
    const r = await pool.query(
      `INSERT INTO expenses (room_id, amount, tag, note, who, spent_on, receipt)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [id, amount, tag, note, who, date, receipt]
    );
    return Response.json({ id: r.rows[0].id });
  } catch (e) {
    console.error(e);
    return fail('Database error', 500);
  }
}
