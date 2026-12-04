-- Optional: the app creates/updates these tables automatically on first request.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS rooms (
  id         TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS pin_hash TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS pin_salt TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS pin_fails INT NOT NULL DEFAULT 0;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS owner_hash TEXT;

CREATE TABLE IF NOT EXISTS expenses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id    TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  tag        TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  who        TEXT NOT NULL DEFAULT 'Someone',
  spent_on   DATE NOT NULL,
  receipt    BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS expenses_room_date_idx ON expenses (room_id, spent_on DESC);

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,
  room_id    TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  who        TEXT NOT NULL DEFAULT '',
  tz         TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
