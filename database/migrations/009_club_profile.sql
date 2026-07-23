CREATE TABLE IF NOT EXISTS uploaded_media (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, media_type TEXT NOT NULL, storage_key TEXT NOT NULL UNIQUE, mime_type TEXT NOT NULL,
  width INTEGER NOT NULL, height INTEGER NOT NULL, size_bytes INTEGER NOT NULL, checksum TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing', FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_uploaded_media_owner ON uploaded_media(local_user_id,status);
CREATE TABLE IF NOT EXISTS uploaded_media_variants (
  id TEXT PRIMARY KEY, media_id TEXT NOT NULL, variant TEXT NOT NULL, storage_key TEXT NOT NULL UNIQUE, mime_type TEXT NOT NULL,
  width INTEGER NOT NULL, height INTEGER NOT NULL, size_bytes INTEGER NOT NULL, UNIQUE(media_id,variant), FOREIGN KEY(media_id) REFERENCES uploaded_media(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS club_profiles (
  id TEXT PRIMARY KEY, local_user_id TEXT NOT NULL, community_id TEXT NOT NULL, club_name TEXT NOT NULL, short_name TEXT,
  logo_media_id TEXT, primary_color TEXT NOT NULL, secondary_color TEXT NOT NULL, accent_color TEXT, trainer_name TEXT, trainer_media_id TEXT,
  stadium_name TEXT, founded_year INTEGER, motto TEXT, description TEXT, city TEXT, country TEXT, nickname TEXT, fan_name TEXT, website_label TEXT,
  preferred_formation TEXT, branding_enabled INTEGER NOT NULL DEFAULT 1, trainer_preferences_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, schema_version INTEGER NOT NULL DEFAULT 1,
  UNIQUE(local_user_id,community_id), FOREIGN KEY(local_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(logo_media_id) REFERENCES uploaded_media(id) ON DELETE SET NULL, FOREIGN KEY(trainer_media_id) REFERENCES uploaded_media(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_club_profiles_owner ON club_profiles(local_user_id,community_id);
