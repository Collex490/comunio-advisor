-- @no-transaction
PRAGMA foreign_keys = OFF;

-- History snapshots are long-term analytics data.  They keep sync_run_id as an
-- immutable provenance value, but must not depend on the short-lived
-- comunio_sync_runs rows that are removed with a Comunio connection.
CREATE TABLE history_snapshots_new (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL,
  local_user_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  sync_status TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('complete', 'partial')),
  schema_version INTEGER NOT NULL CHECK (schema_version > 0),
  has_squad INTEGER NOT NULL CHECK (has_squad IN (0, 1)),
  has_transfer_market INTEGER NOT NULL CHECK (has_transfer_market IN (0, 1)),
  has_standings INTEGER NOT NULL CHECK (has_standings IN (0, 1)),
  has_matchday INTEGER NOT NULL CHECK (has_matchday IN (0, 1)),
  has_lineup INTEGER NOT NULL CHECK (has_lineup IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (local_user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (local_user_id, community_id, sync_run_id)
);

INSERT INTO history_snapshots_new (
  id, community_id, local_user_id, remote_user_id, captured_at, sync_run_id,
  sync_status, status, schema_version, has_squad, has_transfer_market,
  has_standings, has_matchday, has_lineup, created_at
)
SELECT
  id, community_id, local_user_id, remote_user_id, captured_at, sync_run_id,
  sync_status, status, schema_version, has_squad, has_transfer_market,
  has_standings, has_matchday, has_lineup, created_at
FROM history_snapshots;

DROP TABLE history_snapshots;
ALTER TABLE history_snapshots_new RENAME TO history_snapshots;

CREATE INDEX IF NOT EXISTS idx_history_snapshots_account_time
  ON history_snapshots(local_user_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_snapshots_community_time
  ON history_snapshots(local_user_id, community_id, captured_at DESC);

-- Attempts are diagnostic metadata for local snapshot persistence.  Preserve
-- them across sync-run cleanup as well, while keeping their optional link to the
-- resulting long-term snapshot.
CREATE TABLE history_snapshot_attempts_new (
  sync_run_id TEXT NOT NULL,
  local_user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  snapshot_id TEXT,
  attempted_at TEXT NOT NULL,
  error_code TEXT,
  error_message TEXT,
  PRIMARY KEY (sync_run_id, local_user_id),
  FOREIGN KEY (local_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (snapshot_id) REFERENCES history_snapshots(id) ON DELETE SET NULL
);

INSERT INTO history_snapshot_attempts_new (
  sync_run_id, local_user_id, status, snapshot_id, attempted_at, error_code, error_message
)
SELECT
  sync_run_id, local_user_id, status, snapshot_id, attempted_at, error_code, error_message
FROM history_snapshot_attempts;

DROP TABLE history_snapshot_attempts;
ALTER TABLE history_snapshot_attempts_new RENAME TO history_snapshot_attempts;

CREATE INDEX IF NOT EXISTS idx_history_attempts_owner_time
  ON history_snapshot_attempts(local_user_id, attempted_at DESC);

PRAGMA foreign_keys = ON;
