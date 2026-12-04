const MAX_RECEIPT = 700 * 1024;

// Validates expense fields. partial=true only checks fields that are present (for edits).
export function parseExpense(b, { partial = false } = {}) {
  const v = {};
  if (!partial || b.amount !== undefined) {
    const a = Number(b.amount);
    if (!(a > 0) || a > 1e9) return { error: 'Enter a valid amount' };
    v.amount = Math.round(a * 100) / 100;
  }
  if (!partial || b.tag !== undefined) {
    const t = String(b.tag || '').trim().slice(0, 30);
    if (!t) return { error: 'Tag is required' };
    v.tag = t;
  }
  if (!partial || b.note !== undefined) v.note = String(b.note || '').trim().slice(0, 120);
  if (!partial || b.who !== undefined) v.who = String(b.who || '').trim().slice(0, 30) || 'Someone';
  if (!partial || b.date !== undefined) {
    const d = String(b.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) return { error: 'Invalid date' };
    v.date = d;
  }
  if (b.receipt) {
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(b.receipt);
    if (!m) return { error: 'Receipt must be a JPEG image' };
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > MAX_RECEIPT) return { error: 'Receipt image too large' };
    v.receipt = buf;
  }
  return { value: v };
}
