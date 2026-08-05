SHELL := /bin/bash
PORT ?= 8099

# choose .env if it exists, otherwise /dev/null
DOTENV ?= $(firstword $(wildcard .env) /dev/null)
export UV_ENV_FILE := $(DOTENV)

.PHONY: help sync run dev fmt demo-report

help:
	@echo "Targets:"
	@echo "  sync   - uv sync dependencies"
	@echo "  run    - run the API server"
	@echo "  dev    - run with reload"
	@echo "  fmt    - no-op placeholder (project not using formatter)"
	@echo "  demo-report - call /report/generate with a sample payload"

sync:
	uv sync

run:
	uv run uvicorn main:app --host 0.0.0.0 --port $(PORT)

dev:
	uv run uvicorn main:app --host 0.0.0.0 --port $(PORT) --reload

fmt:
	@true

demo-report:
	@curl -sS -X POST "http://localhost:$(PORT)/report/generate" \
		-H "Content-Type: application/json" \
		-d @demo-payload.json
