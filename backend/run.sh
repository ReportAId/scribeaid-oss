#!/usr/bin/env bash
set -euo pipefail

if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -r requirements.txt

export PORT=${PORT:-8099}
exec uvicorn main:app --host 0.0.0.0 --port "$PORT" --reload


