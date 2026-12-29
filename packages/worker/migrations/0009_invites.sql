-- Invites made on a signed-in device. Each lets one more device in, once, as the person it names.
-- Only a hash of the secret is here. Signing out the device that made one takes it back.
CREATE TABLE invites (
  secret_hash TEXT PRIMARY KEY,
  person TEXT NOT NULL,
  kind TEXT NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  UNIQUE (person, kind)
);

-- Whose passkey a question was about, so that a device that changes hands cannot answer it.
ALTER TABLE passkey_challenges ADD COLUMN person TEXT;
