import { pool, ensureSchema, newRoomId, fail } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST() {
  if (!process.env.DATABASE_URL) return fail('DATABASE_URL is not set', 500);
  try {
    await ensureSchema();
    const id = newRoomId();
    await pool.query('INSERT INTO rooms (id) VALUES ($1)', [id]);
    return Response.json({ id });
  } catch (e) {
    console.error(e);
    return fail('Database error', 500);
  }
}
