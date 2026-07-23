#!/usr/bin/env sh
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"
DATA_DIR="${DATA_DIR:-production-data}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
ENV_ARGS=""
if [ -f ".env.production" ]; then
  ENV_ARGS="--env-file .env.production"
fi
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"
ARCHIVE="${BACKUP_DIR}/comunio-advisor-${TIMESTAMP}.tar.gz"

mkdir -p "$TARGET_DIR" "$BACKUP_DIR"

if [ -f "$COMPOSE_FILE" ]; then
  docker compose -f "$COMPOSE_FILE" $ENV_ARGS exec -T api node -e "import Database from 'better-sqlite3'; const db=new Database(process.env.DATABASE_PATH); db.pragma('wal_checkpoint(TRUNCATE)'); db.close();" >/dev/null
fi

mkdir -p "$TARGET_DIR/database" "$TARGET_DIR/uploads"
cp -a "$DATA_DIR/database/." "$TARGET_DIR/database/" 2>/dev/null || true
cp -a "$DATA_DIR/uploads/." "$TARGET_DIR/uploads/" 2>/dev/null || true
cp -a database/migrations "$TARGET_DIR/migrations"

tar -czf "$ARCHIVE" -C "$BACKUP_DIR" "$TIMESTAMP"
rm -rf "$TARGET_DIR"

echo "Backup written: $ARCHIVE"
