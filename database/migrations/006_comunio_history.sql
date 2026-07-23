PRAGMA foreign_keys = ON;

-- Phase 3D append-only history. Values are normalized at capture time and are
-- never reconstructed or rewritten by normal application code.
CREATE TABLE IF NOT EXISTS history_snapshots (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL,
  local_user_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  sync_status TEXT NOT NULL CHECK (sync_status IN ('success', 'partial')),
  status TEXT NOT NULL CHECK (status IN ('complete', 'partial')),
  schema_version INTEGER NOT NULL CHECK (schema_version > 0),
  has_squad INTEGER NOT NULL CHECK (has_squad IN (0, 1)),
  has_transfer_market INTEGER NOT NULL CHECK (has_transfer_market IN (0, 1)),
  has_standings INTEGER NOT NULL CHECK (has_standings IN (0, 1)),
  has_matchday INTEGER NOT NULL CHECK (has_matchday IN (0, 1)),
  has_lineup INTEGER NOT NULL CHECK (has_lineup IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (local_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (sync_run_id, local_user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE RESTRICT,
  UNIQUE (local_user_id, community_id, sync_run_id)
);

CREATE TABLE IF NOT EXISTS history_account_values (
  snapshot_id TEXT PRIMARY KEY,
  balance INTEGER,
  squad_market_value INTEGER,
  total_wealth INTEGER,
  total_points INTEGER,
  league_position INTEGER,
  squad_size INTEGER CHECK (squad_size IS NULL OR squad_size >= 0),
  transfer_market_count INTEGER CHECK (transfer_market_count IS NULL OR transfer_market_count >= 0),
  recommended_formation TEXT,
  lineup_score REAL,
  FOREIGN KEY (snapshot_id) REFERENCES history_snapshots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS history_player_values (
  snapshot_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  club_key TEXT,
  club_name TEXT,
  position TEXT NOT NULL,
  market_value INTEGER,
  points INTEGER,
  status TEXT,
  in_squad INTEGER NOT NULL CHECK (in_squad IN (0, 1)),
  on_transfer_market INTEGER NOT NULL CHECK (on_transfer_market IN (0, 1)),
  lined_up INTEGER CHECK (lined_up IN (0, 1)),
  in_recommended_lineup INTEGER CHECK (in_recommended_lineup IN (0, 1)),
  buy_score REAL,
  sell_score REAL,
  lineup_score REAL,
  PRIMARY KEY (snapshot_id, player_id),
  FOREIGN KEY (snapshot_id) REFERENCES history_snapshots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS history_transfer_market_values (
  snapshot_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  market_value INTEGER,
  status TEXT,
  buy_category TEXT,
  affordable INTEGER CHECK (affordable IN (0, 1)),
  PRIMARY KEY (snapshot_id, player_id),
  FOREIGN KEY (snapshot_id, player_id) REFERENCES history_player_values(snapshot_id, player_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS history_snapshot_attempts (
  sync_run_id TEXT NOT NULL,
  local_user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  snapshot_id TEXT,
  attempted_at TEXT NOT NULL,
  error_code TEXT,
  error_message TEXT,
  PRIMARY KEY (sync_run_id, local_user_id),
  FOREIGN KEY (sync_run_id, local_user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (snapshot_id) REFERENCES history_snapshots(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_history_snapshots_account_time
  ON history_snapshots(local_user_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_snapshots_community_time
  ON history_snapshots(local_user_id, community_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_player_account_time
  ON history_player_values(player_id, snapshot_id, market_value);
CREATE INDEX IF NOT EXISTS idx_history_attempts_owner_time
  ON history_snapshot_attempts(local_user_id, attempted_at DESC);
