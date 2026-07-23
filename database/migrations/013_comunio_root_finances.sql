PRAGMA foreign_keys = ON;

ALTER TABLE comunio_sync_runs ADD COLUMN budget REAL;
ALTER TABLE comunio_sync_runs ADD COLUMN team_value REAL;
ALTER TABLE comunio_sync_runs ADD COLUMN team_count INTEGER;
ALTER TABLE comunio_sync_runs ADD COLUMN team_count_linedup INTEGER;
