#!/usr/bin/env sh
set -eu
COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yml}"
ENV_ARGS=""
if [ -f ".env.production" ]; then
  ENV_ARGS="--env-file .env.production"
fi
docker compose -f "$COMPOSE_FILE" $ENV_ARGS logs --tail="${TAIL:-200}" -f "${1:-}"
