ALTER TABLE comunio_persistent_sessions ADD COLUMN encrypted_refresh_token TEXT;
ALTER TABLE comunio_persistent_sessions ADD COLUMN token_type TEXT;
ALTER TABLE comunio_persistent_sessions ADD COLUMN token_expires_at TEXT;
