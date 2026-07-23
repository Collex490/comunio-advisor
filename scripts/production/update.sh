#!/usr/bin/env sh
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"

if [ ! -f ".env.production" ]; then
  echo ".env.production is missing."
  exit 2
fi

echo "Creating backup before update..."
scripts/production/backup.sh

echo "Validating compose file..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production config >/dev/null

echo "Building updated images..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production build

echo "Applying update..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production up -d

echo "Update started. Check health with scripts/production/status.sh."
