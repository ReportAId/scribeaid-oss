#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT_DIR"

export COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-scribeaid-smoke}
export WEB_PORT=${WEB_PORT:-13000}
export BACKEND_PORT=${BACKEND_PORT:-18099}

cleanup() {
  if [[ ${SMOKE_KEEP_STACK:-0} != "1" ]]; then
    docker compose down --remove-orphans
  fi
}
trap cleanup EXIT

docker compose up --build --detach --wait scribeaid-gateway
SMOKE_BASE_URL="http://127.0.0.1:${WEB_PORT}" node app/web/scripts/compose-smoke.mjs
