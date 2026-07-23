PRAGMA foreign_keys = ON;

-- Phase 3A read-only import storage.  Only normalized fields are persisted;
-- raw_excerpt is optional, bounded and must never contain credentials/cookies.
CREATE TABLE IF NOT EXISTS comunio_sync_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  connection_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  error_code TEXT,
  error_message TEXT,
  source_version TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (connection_id, user_id) REFERENCES comunio_connections(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comunio_sync_runs_owner
  ON comunio_sync_runs(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS comunio_remote_users (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  connection_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  remote_community_id TEXT,
  display_name TEXT,
  blocked INTEGER CHECK (blocked IN (0, 1)),
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (connection_id, user_id) REFERENCES comunio_connections(id, user_id) ON DELETE CASCADE,
  UNIQUE (user_id, connection_id, remote_user_id)
);

CREATE TABLE IF NOT EXISTS comunio_squad_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  tactic TEXT,
  raw_excerpt TEXT CHECK (raw_excerpt IS NULL OR length(raw_excerpt) <= 4096),
  FOREIGN KEY (sync_run_id, user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS comunio_squad_players (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  remote_player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  club_id TEXT,
  club_name TEXT,
  position TEXT,
  market_value_cents INTEGER,
  recommended_value_cents INTEGER,
  points INTEGER,
  average_points REAL,
  matchday_points INTEGER,
  status TEXT,
  lined_up INTEGER CHECK (lined_up IN (0, 1)),
  on_market INTEGER CHECK (on_market IN (0, 1)),
  observed_at TEXT NOT NULL,
  FOREIGN KEY (snapshot_id, user_id) REFERENCES comunio_squad_snapshots(id, user_id) ON DELETE CASCADE,
  UNIQUE (snapshot_id, user_id, remote_player_id)
);

CREATE TABLE IF NOT EXISTS comunio_lineup_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  tactic TEXT,
  lineup_json TEXT NOT NULL CHECK (json_valid(lineup_json)),
  raw_excerpt TEXT CHECK (raw_excerpt IS NULL OR length(raw_excerpt) <= 4096),
  FOREIGN KEY (sync_run_id, user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS comunio_transfer_market_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  next_transfers_at TEXT,
  remaining INTEGER,
  raw_excerpt TEXT CHECK (raw_excerpt IS NULL OR length(raw_excerpt) <= 4096),
  FOREIGN KEY (sync_run_id, user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS comunio_transfer_market_players (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  remote_player_id TEXT NOT NULL,
  remote_owner_id TEXT,
  name TEXT NOT NULL,
  club_name TEXT,
  position TEXT,
  market_value_cents INTEGER,
  recommended_value_cents INTEGER,
  asking_price_cents INTEGER,
  points INTEGER,
  trend REAL,
  status TEXT,
  observed_at TEXT NOT NULL,
  FOREIGN KEY (snapshot_id, user_id) REFERENCES comunio_transfer_market_snapshots(id, user_id) ON DELETE CASCADE,
  UNIQUE (snapshot_id, user_id, remote_player_id)
);

CREATE TABLE IF NOT EXISTS comunio_standings_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  remote_community_id TEXT,
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  period TEXT,
  FOREIGN KEY (sync_run_id, user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS comunio_standing_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  remote_user_id TEXT NOT NULL,
  display_name TEXT,
  position INTEGER,
  total_points INTEGER,
  last_points INTEGER,
  live_points INTEGER,
  team_value_cents INTEGER,
  blocked INTEGER CHECK (blocked IN (0, 1)),
  negative_budget INTEGER CHECK (negative_budget IN (0, 1)),
  FOREIGN KEY (snapshot_id, user_id) REFERENCES comunio_standings_snapshots(id, user_id) ON DELETE CASCADE,
  UNIQUE (snapshot_id, user_id, remote_user_id)
);

CREATE TABLE IF NOT EXISTS comunio_matchday_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sync_run_id TEXT NOT NULL,
  matchday_id TEXT,
  matchday_key TEXT,
  season TEXT,
  observed_at TEXT NOT NULL,
  source_endpoint TEXT NOT NULL,
  started INTEGER CHECK (started IN (0, 1)),
  finished INTEGER CHECK (finished IN (0, 1)),
  FOREIGN KEY (sync_run_id, user_id) REFERENCES comunio_sync_runs(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS comunio_matches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  remote_match_id TEXT NOT NULL,
  home_id TEXT,
  home_name TEXT,
  home_goals INTEGER,
  guest_id TEXT,
  guest_name TEXT,
  guest_goals INTEGER,
  kickoff_at TEXT,
  started INTEGER CHECK (started IN (0, 1)),
  match_report_present INTEGER CHECK (match_report_present IN (0, 1)),
  FOREIGN KEY (snapshot_id, user_id) REFERENCES comunio_matchday_snapshots(id, user_id) ON DELETE CASCADE,
  UNIQUE (snapshot_id, user_id, remote_match_id)
);

CREATE INDEX IF NOT EXISTS idx_comunio_remote_users_owner
  ON comunio_remote_users(user_id, connection_id);
CREATE INDEX IF NOT EXISTS idx_comunio_squad_snapshots_owner
  ON comunio_squad_snapshots(user_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_comunio_lineup_snapshots_owner
  ON comunio_lineup_snapshots(user_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_comunio_market_snapshots_owner
  ON comunio_transfer_market_snapshots(user_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_comunio_standings_snapshots_owner
  ON comunio_standings_snapshots(user_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_comunio_matchday_snapshots_owner
  ON comunio_matchday_snapshots(user_id, observed_at DESC);
