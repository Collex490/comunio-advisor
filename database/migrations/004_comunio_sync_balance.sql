PRAGMA foreign_keys = ON;

ALTER TABLE comunio_sync_runs ADD COLUMN credit REAL;
ALTER TABLE comunio_sync_runs ADD COLUMN offers_json TEXT CHECK (offers_json IS NULL OR json_valid(offers_json));
