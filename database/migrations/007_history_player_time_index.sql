PRAGMA foreign_keys = ON;

-- Kept separate from 006 because existing development installations may have
-- applied the base history tables before the optimized player time index was
-- introduced. The value mirrors immutable snapshot metadata only.
ALTER TABLE history_player_values ADD COLUMN captured_at TEXT;

UPDATE history_player_values
SET captured_at = (
  SELECT captured_at
  FROM history_snapshots
  WHERE history_snapshots.id = history_player_values.snapshot_id
)
WHERE captured_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_history_player_time
  ON history_player_values(player_id, captured_at DESC);
