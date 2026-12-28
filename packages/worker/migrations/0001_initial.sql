-- Signed-in devices. The token itself is never stored, only its SHA-256.
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  person TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);

-- One push registration per device; removed with the device.
CREATE TABLE push_registrations (
  device_id TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  device_token TEXT NOT NULL UNIQUE,
  environment TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Wrong household codes, from every page that accepts one.
CREATE TABLE code_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  address TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX code_attempts_at ON code_attempts(at);

-- Which cooks exist. Their state lives in the cook object.
CREATE TABLE cooks (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- At most one active cook, enforced by the database.
CREATE UNIQUE INDEX one_active_cook ON cooks(status) WHERE status = 'active';
