PRAGMA foreign_keys = ON;

CREATE TABLE player_ai_insights (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT NOT NULL,
  current_situation TEXT NOT NULL,
  comunio_impact TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  recommendation_strength TEXT NOT NULL,
  confidence TEXT NOT NULL,
  evidence_quality TEXT NOT NULL,
  risk_factors TEXT NOT NULL CHECK (json_valid(risk_factors)),
  positive_signals TEXT NOT NULL CHECK (json_valid(positive_signals)),
  open_questions TEXT NOT NULL CHECK (json_valid(open_questions)),
  source_count INTEGER NOT NULL,
  newest_source_at TEXT,
  oldest_source_at TEXT,
  input_fingerprint TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  error_code TEXT,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE player_ai_insight_sources (
  insight_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (insight_id, article_id),
  FOREIGN KEY (insight_id) REFERENCES player_ai_insights(id) ON DELETE CASCADE,
  FOREIGN KEY (article_id) REFERENCES player_news_articles(id) ON DELETE CASCADE
);

CREATE TABLE player_ai_insight_signals (
  insight_id TEXT NOT NULL,
  type TEXT NOT NULL,
  value TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (insight_id, type, ordinal),
  FOREIGN KEY (insight_id) REFERENCES player_ai_insights(id) ON DELETE CASCADE
);

CREATE TABLE player_ai_refreshes (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  input_fingerprint TEXT NOT NULL,
  source_count INTEGER NOT NULL,
  token_usage_input INTEGER,
  token_usage_output INTEGER,
  estimated_cost REAL,
  error_code TEXT,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX idx_player_ai_insights_player_date ON player_ai_insights(player_id, generated_at DESC);
CREATE INDEX idx_player_ai_insights_fingerprint ON player_ai_insights(player_id, input_fingerprint);
CREATE INDEX idx_player_ai_refreshes_player_date ON player_ai_refreshes(player_id, started_at DESC);
