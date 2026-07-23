#!/usr/bin/env sh
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"

echo "Rollback is intentionally manual for database safety."
echo "1. Check the latest backup in backups/."
echo "2. Restore only if the failed update did not introduce irreversible schema changes."
echo "3. Use scripts/production/restore.sh <backup.tar.gz> if restore is safe."
echo "4. Start the previous code/images with docker compose -f $COMPOSE_FILE up -d."
exit 1
