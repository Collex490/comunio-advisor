ALTER TABLE club_player_roles ADD COLUMN dedication TEXT;
ALTER TABLE club_player_roles ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS league_media_posts (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, community_id TEXT NOT NULL, club_id TEXT, player_id TEXT, type TEXT NOT NULL, category TEXT NOT NULL,
  title TEXT NOT NULL, teaser TEXT NOT NULL, body TEXT NOT NULL, source_type TEXT NOT NULL, grounding_data_json TEXT, is_ai_generated INTEGER NOT NULL DEFAULT 0,
  is_fictional INTEGER NOT NULL DEFAULT 0, is_satire INTEGER NOT NULL DEFAULT 0, visibility TEXT NOT NULL DEFAULT 'private', status TEXT NOT NULL DEFAULT 'draft',
  published_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_media_posts_community ON league_media_posts(community_id,status,visibility,published_at DESC);
CREATE TABLE IF NOT EXISTS club_timeline_events (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, community_id TEXT NOT NULL, club_profile_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT, event_date TEXT NOT NULL, source_type TEXT NOT NULL, source_id TEXT, is_manual INTEGER NOT NULL DEFAULT 0, visibility TEXT NOT NULL DEFAULT 'private',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_club_timeline ON club_timeline_events(club_profile_id,event_date DESC);
