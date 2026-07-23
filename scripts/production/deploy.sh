#!/usr/bin/env sh
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"

if [ ! -f ".env.production" ]; then
  echo ".env.production is missing. Copy .env.production.example and fill real secrets first."
  exit 2
fi

mkdir -p production-data/database production-data/uploads backups

echo "Validating compose file..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production config >/dev/null

echo "Building production images..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production build

echo "Starting production stack..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production up -d

echo "Waiting for health checks..."
docker compose -f "$COMPOSE_FILE" --env-file .env.production ps
echo "Run scripts/production/status.sh and the documented smoke test after the containers are healthy."
