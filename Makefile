# ScribeAId — development entrypoints
#
# Every target below is expected to work from a fresh clone. If one doesn't,
# that's a bug: please open an issue.

BACKEND_PORT ?= 8099
WEB_PORT     ?= 3001
ASR_PORT     ?= 8000
API_URL       ?=
WEBSOCKET_URL ?=

# The backend and the ASR service read the root .env when it exists.
ENV_FILE = $(if $(wildcard .env),--env-file ../.env)

IMAGE_REGISTRY ?= ghcr.io/reportaid
VERSION        ?= latest
WEB_BUILD_ARGS = $(if $(API_URL),--build-arg API_URL=$(API_URL)) $(if $(WEBSOCKET_URL),--build-arg WEBSOCKET_URL=$(WEBSOCKET_URL))

.PHONY: help install deps-web build-shared dev dev-local dev-backend dev-backend-local dev-asr \
        dev-web dev-desktop lint typecheck format test test-backend test-asr test-web \
        build build-web build-backend build-asr up down logs smoke-compose smoke-prod-compose clean

help: ## Show this help
	@echo "ScribeAId — available targets:"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------
install: deps-web ## Install all dependencies and build the shared packages
	cd backend && uv sync
	cd asr && uv sync

deps-web: ## Install the pnpm workspace and build the shared packages
	cd app && pnpm install --frozen-lockfile && pnpm build:shared

build-shared: ## Build the shared workspace packages (web/desktop depend on their .d.ts)
	cd app && pnpm build:shared

# ---------------------------------------------------------------------------
# Development
# ---------------------------------------------------------------------------
dev: ## Run backend and web app together (transcription via OpenAI)
	@$(MAKE) -j2 dev-backend dev-web

dev-local: ## Run the full stack with self-hosted transcription
	@$(MAKE) -j3 dev-asr dev-backend-local dev-web

dev-backend: ## Run the FastAPI backend with reload (uv run syncs its dependencies)
	cd backend && uv run $(ENV_FILE) uvicorn main:app --host 0.0.0.0 --port $(BACKEND_PORT) --reload

dev-backend-local: ## Run the backend with transcription pointed at the local ASR service
	cd backend && TRANSCRIPTION_BASE_URL=http://localhost:$(ASR_PORT)/v1 \
		uv run $(ENV_FILE) uvicorn main:app --host 0.0.0.0 --port $(BACKEND_PORT) --reload

dev-asr: ## Run the self-hosted speech-to-text service (downloads the model on first start)
	cd asr && uv run $(ENV_FILE) uvicorn main:app --host 0.0.0.0 --port $(ASR_PORT)

dev-web: deps-web ## Run the web app dev server
	cd app && DEV_BACKEND_URL=http://localhost:$(BACKEND_PORT) pnpm --filter web dev --port $(WEB_PORT)

dev-desktop: deps-web ## Run the Electron desktop shell
	cd app && pnpm --filter desktop dev

# ---------------------------------------------------------------------------
# Quality
# ---------------------------------------------------------------------------
lint: ## Lint the pnpm workspace
	cd app && pnpm -r lint

typecheck: ## Typecheck the pnpm workspace
	cd app && pnpm -r typecheck

format: ## Format all sources with prettier
	cd app && pnpm format:write

test: test-backend test-asr test-web ## Run all test suites

test-backend: ## Run backend pytest suite
	cd backend && uv run pytest

test-asr: ## Run ASR service pytest suite (model is stubbed, no download)
	cd asr && uv run pytest

test-web: ## Run web Playwright suite (starts its own dev server)
	cd app/web && pnpm exec playwright test

# ---------------------------------------------------------------------------
# Docker
# ---------------------------------------------------------------------------
build: build-web build-backend build-asr ## Build all container images

build-asr: ## Build the self-hosted transcription image
	cd asr && docker build . --tag $(IMAGE_REGISTRY)/scribeaid-asr:$(VERSION)

build-web: ## Build the web image
	cd app && docker build . --target web --tag $(IMAGE_REGISTRY)/scribeaid-web:$(VERSION) $(WEB_BUILD_ARGS)

build-backend: ## Build the backend image
	cd backend && docker build . --tag $(IMAGE_REGISTRY)/scribeaid-backend:$(VERSION)

up: ## Start the stack with Compose
	docker compose up --build -d

down: ## Stop the Compose stack
	docker compose down

logs: ## Follow Compose logs
	docker compose logs -f

smoke-compose: ## Build and smoke-test the local Compose stack
	bash scripts/smoke-compose.sh

smoke-prod-compose: ## Smoke-test docker-compose.prod.yml with a local identity provider
	bash scripts/smoke-prod-compose.sh

clean: ## Remove build artifacts and caches
	rm -rf app/web/dist app/desktop/out app/web/playwright-report app/web/test-results
	find . -name __pycache__ -type d -prune -exec rm -rf {} +
