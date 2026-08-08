#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT_DIR"

export COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-scribeaid-postgres-smoke}
export BACKEND_PORT=${BACKEND_PORT:-18099}
export POSTGRES_PORT=${POSTGRES_PORT:-15432}

compose=(docker compose -f docker-compose.yml -f docker-compose.postgres.yml)

cleanup() {
  if [[ ${SMOKE_KEEP_STACK:-0} != "1" ]]; then
    "${compose[@]}" down --volumes --remove-orphans
  fi
}
trap cleanup EXIT

"${compose[@]}" build scribeaid-backend
"${compose[@]}" up --detach --wait scribeaid-postgres
TEST_DATABASE_URL="postgresql+psycopg://scribeaid:scribeaid@127.0.0.1:${POSTGRES_PORT}/scribeaid" \
  uv run --directory backend pytest tests/test_persistence.py tests/test_identity.py -v
"${compose[@]}" run --rm scribeaid-backend alembic downgrade base
"${compose[@]}" run --rm scribeaid-backend alembic upgrade head
"${compose[@]}" up --detach --wait scribeaid-backend

python3 -c "import json, urllib.request; response = json.load(urllib.request.urlopen('http://127.0.0.1:${BACKEND_PORT}/ready')); assert response['status'] == 'ready'; assert response['checks'] == {'database': 'ready'}"
