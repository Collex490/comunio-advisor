PRAGMA foreign_keys = ON;

CREATE TABLE news_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  source_type TEXT NOT NULL,
  reliability_tier TEXT NOT NULL,
  language TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  configuration_version TEXT NOT NULL DEFAULT 'v1',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(domain)
);

CREATE TABLE player_news_articles (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  title TEXT NOT NULL,
  snippet TEXT,
  source_id TEXT NOT NULL,
  source_domain TEXT NOT NULL,
  article_url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  external_id TEXT,
  published_at TEXT,
  discovered_at TEXT NOT NULL,
  author TEXT,
  language TEXT,
  image_url TEXT,
  content_fingerprint TEXT NOT NULL,
  confirmation_level TEXT NOT NULL,
  status TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT,
  raw_metadata_version TEXT NOT NULL DEFAULT 'v1',
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  FOREIGN KEY (source_id) REFERENCES news_sources(id) ON DELETE RESTRICT,
  UNIQUE(player_id, canonical_url),
  UNIQUE(player_id, content_fingerprint)
);

CREATE TABLE player_news_tags (
  article_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (article_id, tag),
  FOREIGN KEY (article_id) REFERENCES player_news_articles(id) ON DELETE CASCADE
);

CREATE TABLE player_news_refreshes (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL,
  provider TEXT NOT NULL,
  query_count INTEGER NOT NULL DEFAULT 0,
  result_count INTEGER NOT NULL DEFAULT 0,
  accepted_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX idx_player_news_articles_player_date ON player_news_articles(player_id, published_at DESC, discovered_at DESC);
CREATE INDEX idx_player_news_articles_status_expiry ON player_news_articles(status, expires_at);
CREATE INDEX idx_player_news_tags_tag ON player_news_tags(tag);
CREATE INDEX idx_player_news_refreshes_player_date ON player_news_refreshes(player_id, started_at DESC);
