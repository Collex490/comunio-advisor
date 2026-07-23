PRAGMA foreign_keys = ON;

ALTER TABLE comunio_squad_players ADD COLUMN player_uuid TEXT;
ALTER TABLE comunio_transfer_market_players ADD COLUMN player_uuid TEXT;
ALTER TABLE history_player_values ADD COLUMN player_uuid TEXT;
ALTER TABLE history_transfer_market_values ADD COLUMN player_uuid TEXT;

INSERT OR IGNORE INTO players(id, provider, external_player_id, name, position, club, created_at, updated_at)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       'comunio',
       remote_player_id,
       COALESCE(NULLIF(name, ''), 'Unbekannter Comunio-Spieler'),
       COALESCE(NULLIF(position, ''), 'unknown'),
       COALESCE(NULLIF(club_name, ''), 'Verein unbekannt'),
       observed_at,
       observed_at
FROM comunio_squad_players
WHERE remote_player_id IS NOT NULL;

INSERT OR IGNORE INTO players(id, provider, external_player_id, name, position, club, created_at, updated_at)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       'comunio',
       remote_player_id,
       COALESCE(NULLIF(name, ''), 'Unbekannter Comunio-Spieler'),
       COALESCE(NULLIF(position, ''), 'unknown'),
       COALESCE(NULLIF(club_name, ''), 'Verein unbekannt'),
       observed_at,
       observed_at
FROM comunio_transfer_market_players
WHERE remote_player_id IS NOT NULL;

INSERT OR IGNORE INTO players(id, provider, external_player_id, name, position, club, created_at, updated_at)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       'comunio',
       player_id,
       COALESCE(NULLIF(player_name, ''), 'Unbekannter Comunio-Spieler'),
       COALESCE(NULLIF(position, ''), 'unknown'),
       COALESCE(NULLIF(club_name, ''), 'Verein unbekannt'),
       COALESCE(captured_at, datetime('now')),
       COALESCE(captured_at, datetime('now'))
FROM history_player_values
WHERE player_id IS NOT NULL;

UPDATE comunio_squad_players
SET player_uuid = (
  SELECT players.id
  FROM players
  WHERE players.provider = 'comunio'
    AND players.external_player_id = comunio_squad_players.remote_player_id
)
WHERE player_uuid IS NULL;

UPDATE comunio_transfer_market_players
SET player_uuid = (
  SELECT players.id
  FROM players
  WHERE players.provider = 'comunio'
    AND players.external_player_id = comunio_transfer_market_players.remote_player_id
)
WHERE player_uuid IS NULL;

UPDATE history_player_values
SET player_uuid = (
  SELECT players.id
  FROM players
  WHERE players.provider = 'comunio'
    AND players.external_player_id = history_player_values.player_id
)
WHERE player_uuid IS NULL;

UPDATE history_transfer_market_values
SET player_uuid = (
  SELECT players.id
  FROM players
  WHERE players.provider = 'comunio'
    AND players.external_player_id = history_transfer_market_values.player_id
)
WHERE player_uuid IS NULL;

CREATE INDEX IF NOT EXISTS idx_comunio_squad_players_uuid
  ON comunio_squad_players(user_id, player_uuid);
CREATE INDEX IF NOT EXISTS idx_comunio_transfer_market_players_uuid
  ON comunio_transfer_market_players(user_id, player_uuid);
CREATE INDEX IF NOT EXISTS idx_history_player_values_uuid_time
  ON history_player_values(player_uuid, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_transfer_market_values_uuid
  ON history_transfer_market_values(player_uuid);
