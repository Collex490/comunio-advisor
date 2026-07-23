-- @no-transaction
PRAGMA foreign_keys = OFF;

CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin', 'user')),
  status TEXT NOT NULL CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  normalized_email TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  last_login_at TEXT,
  locked_at TEXT
);

INSERT INTO users_new (
  id, email, password_hash, display_name, role, status, created_at, updated_at,
  normalized_email, must_change_password, last_login_at, locked_at
)
SELECT
  id,
  email,
  password_hash,
  display_name,
  CASE
    WHEN role = 'admin'
      AND id = (SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'superadmin')
    THEN 'superadmin'
    ELSE role
  END,
  status,
  created_at,
  updated_at,
  normalized_email,
  0,
  NULL,
  CASE WHEN status = 'disabled' THEN updated_at ELSE NULL END
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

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

CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, status);

PRAGMA foreign_keys = ON;
