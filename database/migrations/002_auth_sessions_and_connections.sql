PRAGMA foreign_keys = ON;

ALTER TABLE users ADD COLUMN normalized_email TEXT;

UPDATE users
SET normalized_email = lower(trim(email))
WHERE normalized_email IS NULL;

CREATE UNIQUE INDEX idx_users_normalized_email
ON users(normalized_email);

CREATE TRIGGER users_normalized_email_insert
BEFORE INSERT ON users
WHEN NEW.normalized_email IS NULL
  OR NEW.normalized_email = ''
  OR NEW.normalized_email != lower(trim(NEW.email))
BEGIN
  SELECT RAISE(ABORT, 'normalized email is required');
END;

CREATE TRIGGER users_normalized_email_update
BEFORE UPDATE OF email, normalized_email ON users
WHEN NEW.normalized_email IS NULL
  OR NEW.normalized_email = ''
  OR NEW.normalized_email != lower(trim(NEW.email))
BEGIN
  SELECT RAISE(ABORT, 'normalized email is required');
END;

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE comunio_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  account_label TEXT NOT NULL,
  external_username TEXT NOT NULL,
  encrypted_secret TEXT NOT NULL,
  encryption_key_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('configured', 'unverified', 'disabled', 'error')),
  last_verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (user_id, provider),
  UNIQUE (id, user_id)
);

CREATE INDEX idx_comunio_connections_owner
ON comunio_connections(user_id);
