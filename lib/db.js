import { randomBytes } from 'crypto';
import { Pool } from 'pg';

const url = process.env.DATABASE_URL;
const local = !url || /localhost|127\.0\.0\.1/.test(url);

const g = globalThis;
export const pool =
  g.__pgPool ||
  (g.__pgPool = new Pool({
    connectionString: url,
    ssl: local ? false : { rejectUnauthorized: false },
    max: 5,
  }));

let ready;
export function ensureSchema() {
  if (!ready) {
    ready = pool
      .query(
        `CREATE EXTENSION IF NOT EXISTS pgcrypto;
         CREATE TABLE IF NOT EXISTS rooms (
           id TEXT PRIMARY KEY,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         CREATE TABLE IF NOT EXISTS expenses (
           id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
           room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
           amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
           tag TEXT NOT NULL,
           note TEXT NOT NULL DEFAULT '',
           who TEXT NOT NULL DEFAULT 'Someone',
           spent_on DATE NOT NULL,
           receipt BYTEA,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         CREATE INDEX IF NOT EXISTS expenses_room_date_idx ON expenses (room_id, spent_on DESC);`
      )
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready;
}

export const ROOM_RE = /^[A-Z0-9]{6,12}$/;

export function newRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export async function roomExists(id) {
  if (!ROOM_RE.test(id)) return false;
  const r = await pool.query('SELECT 1 FROM rooms WHERE id=$1', [id]);
  return r.rowCount > 0;
}

export function fail(msg, status = 400) {
  return Response.json({ error: msg }, { status });
}
