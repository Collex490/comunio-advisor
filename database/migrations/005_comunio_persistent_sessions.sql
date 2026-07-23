PRAGMA foreign_keys = ON;

CREATE TABLE comunio_persistent_sessions (
  connection_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  encrypted_cookie_header TEXT,
  encrypted_authorization_header TEXT,
  encryption_key_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'expired')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (connection_id, user_id) REFERENCES comunio_connections(id, user_id) ON DELETE CASCADE,
  CHECK (
    (status = 'connected' AND encrypted_cookie_header IS NOT NULL)
    OR
    (status = 'expired' AND encrypted_cookie_header IS NULL AND encrypted_authorization_header IS NULL)
  )
);

CREATE INDEX idx_comunio_persistent_sessions_owner
ON comunio_persistent_sessions(user_id);
