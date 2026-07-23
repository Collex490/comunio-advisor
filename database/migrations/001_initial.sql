PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE leagues (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_community_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TRIGGER enforce_single_league
BEFORE INSERT ON leagues
WHEN (SELECT COUNT(*) FROM leagues) >= 1
BEGIN
  SELECT RAISE(ABORT, 'only one league is allowed');
END;

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  league_id TEXT NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  external_user_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (league_id, name),
  UNIQUE (id, user_id)
);

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  external_player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  club TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider, external_player_id)
);

CREATE TABLE squad_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  purchase_price_cents INTEGER NOT NULL CHECK (purchase_price_cents >= 0),
  status TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  left_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES teams(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE RESTRICT
);

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES teams(id, user_id) ON DELETE CASCADE
);

CREATE TABLE transfer_markets (
  id TEXT PRIMARY KEY,
  league_id TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE
);

CREATE TABLE transfer_market_entries (
  id TEXT PRIMARY KEY,
  transfer_market_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  seller_team_id TEXT,
  asking_price_cents INTEGER NOT NULL CHECK (asking_price_cents >= 0),
  expires_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (transfer_market_id) REFERENCES transfer_markets(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE RESTRICT,
  FOREIGN KEY (seller_team_id) REFERENCES teams(id) ON DELETE SET NULL
);

CREATE TABLE recommendations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  player_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('buy', 'sell', 'risk', 'budget')),
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  confidence TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES teams(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
);

CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  player_id TEXT,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility = 'private'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES teams(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
);

CREATE TABLE league_settings (
  league_id TEXT PRIMARY KEY,
  settings_json TEXT NOT NULL CHECK (json_valid(settings_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE
);

CREATE INDEX idx_squad_entries_owner ON squad_entries(user_id, team_id);
CREATE INDEX idx_budgets_owner_observed ON budgets(user_id, team_id, observed_at DESC);
CREATE INDEX idx_recommendations_owner ON recommendations(user_id, team_id);
CREATE INDEX idx_notes_owner ON notes(user_id, team_id);
CREATE INDEX idx_market_entries_market ON transfer_market_entries(transfer_market_id);
