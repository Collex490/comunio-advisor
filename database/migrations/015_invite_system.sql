PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  email TEXT,
  display_name TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  used_at TEXT,
  used_by TEXT,
  revoked_at TEXT,
  revoked_by TEXT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_user_invites_status
ON user_invites(expires_at, used_at, revoked_at);

CREATE INDEX IF NOT EXISTS idx_user_invites_created_by
ON user_invites(created_by, created_at DESC);
