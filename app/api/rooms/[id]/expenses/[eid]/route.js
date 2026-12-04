import { pool, fail, handle, UUID_RE } from '@/lib/db';
import { getAccess } from '@/lib/auth';
import { parseExpense } from '@/lib/expense';

export const dynamic = 'force-dynamic';

// Edit an expense, or restore one that was just deleted ({ restore: true })
export const PATCH = handle(async (req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  if (!UUID_RE.test(params.eid)) return fail('Bad id');
  const b = await req.json().catch(() => null);
  if (!b) return fail('Invalid JSON');

  if (b.restore) {
    const r = await pool.query('UPDATE expenses SET deleted_at=NULL WHERE id=$1 AND room_id=$2', [params.eid, a.id]);
    return r.rowCount ? Response.json({ ok: true }) : fail('Not found', 404);
  }

  const p = parseExpense(b, { partial: true });
  if (p.error) return fail(p.error);
  const v = p.value;
  const cols = { amount: 'amount', tag: 'tag', note: 'note', who: 'who', date: 'spent_on', receipt: 'receipt' };
  const sets = [], vals = [a.id, params.eid];
  for (const [k, c] of Object.entries(cols)) {
    if (v[k] !== undefined) { vals.push(v[k]); sets.push(`${c}=$${vals.length}`); }
  }
  if (b.removeReceipt && v.receipt === undefined) sets.push('receipt=NULL');
  if (!sets.length) return fail('Nothing to update');
  const r = await pool.query(
    `UPDATE expenses SET ${sets.join(', ')} WHERE room_id=$1 AND id=$2 AND deleted_at IS NULL`, vals);
  return r.rowCount ? Response.json({ ok: true }) : fail('Not found', 404);
});

// Soft delete: recoverable for a day via undo
export const DELETE = handle(async (_req, { params }) => {
  const a = await getAccess(params.id);
  if (a.error) return a.error;
  if (!UUID_RE.test(params.eid)) return fail('Bad id');
  const r = await pool.query(
    'UPDATE expenses SET deleted_at=now() WHERE id=$1 AND room_id=$2 AND deleted_at IS NULL', [params.eid, a.id]);
  return r.rowCount ? Response.json({ ok: true }) : fail('Not found', 404);
});
