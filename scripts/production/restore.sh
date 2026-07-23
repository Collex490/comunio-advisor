#!/usr/bin/env sh
set -eu

if [ "${1:-}" = "" ]; then
  echo "Usage: scripts/production/restore.sh backups/comunio-advisor-YYYYMMDDTHHMMSSZ.tar.gz"
  exit 2
fi

ARCHIVE="$1"
COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"
DATA_DIR="${DATA_DIR:-production-data}"
RESTORE_TMP="${RESTORE_TMP:-production-data/.restore-tmp}"
ENV_ARGS=""
if [ -f ".env.production" ]; then
  ENV_ARGS="--env-file .env.production"
fi

if [ ! -f "$ARCHIVE" ]; then
  echo "Backup archive not found: $ARCHIVE"
  exit 2
fi

echo "Stopping application containers before restore..."
docker compose -f "$COMPOSE_FILE" $ENV_ARGS stop api web

rm -rf "$RESTORE_TMP"
mkdir -p "$RESTORE_TMP"
tar -xzf "$ARCHIVE" -C "$RESTORE_TMP"

SNAPSHOT_DIR="$(find "$RESTORE_TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
if [ ! -d "$SNAPSHOT_DIR/database" ]; then
  echo "Invalid backup: database directory is missing."
  exit 1
fi

RESTORE_STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
if [ -d "$DATA_DIR/database" ]; then
  mv "$DATA_DIR/database" "$DATA_DIR/database.before-restore-$RESTORE_STAMP"
fi
if [ -d "$DATA_DIR/uploads" ]; then
  mv "$DATA_DIR/uploads" "$DATA_DIR/uploads.before-restore-$RESTORE_STAMP"
fi

mkdir -p "$DATA_DIR"
cp -a "$SNAPSHOT_DIR/database" "$DATA_DIR/database"
if [ -d "$SNAPSHOT_DIR/uploads" ]; then
  cp -a "$SNAPSHOT_DIR/uploads" "$DATA_DIR/uploads"
else
  mkdir -p "$DATA_DIR/uploads"
fi

rm -rf "$RESTORE_TMP"
echo "Restore finished. Previous data was kept with .before-restore-$RESTORE_STAMP suffix."
echo "Start with: docker compose -f $COMPOSE_FILE up -d"
