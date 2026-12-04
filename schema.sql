-- Optional: the app creates these tables automatically on first request.
CREATE TABLE IF NOT EXISTS rooms (
  id         TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id      TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  tag          TEXT NOT NULL,
  note         TEXT NOT NULL DEFAULT '',
  who          TEXT NOT NULL DEFAULT 'Someone',
  spent_on     DATE NOT NULL,
  receipt      BYTEA,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS expenses_room_date_idx ON expenses (room_id, spent_on DESC);
