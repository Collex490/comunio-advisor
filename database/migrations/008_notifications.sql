CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, community_id TEXT NOT NULL, type TEXT NOT NULL, category TEXT NOT NULL, priority TEXT NOT NULL,
  title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, occurred_at TEXT, read_at TEXT, dismissed_at TEXT, expires_at TEXT,
  player_id TEXT, source_entity_type TEXT NOT NULL, source_entity_id TEXT NOT NULL, source_fingerprint TEXT NOT NULL,
  action_type TEXT, action_target TEXT, metadata_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'active', schema_version INTEGER NOT NULL DEFAULT 1,
  UNIQUE(local_user_id, community_id, source_fingerprint), FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_status ON notifications(local_user_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS notification_generation_runs (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, trigger_type TEXT NOT NULL, trigger_id TEXT NOT NULL, started_at TEXT NOT NULL, completed_at TEXT,
  status TEXT NOT NULL, generated_count INTEGER NOT NULL DEFAULT 0, skipped_duplicate_count INTEGER NOT NULL DEFAULT 0, error_code TEXT,
  UNIQUE(local_user_id, trigger_type, trigger_id), FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE
);
