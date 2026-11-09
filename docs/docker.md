# Docker Usage

## Local stack

Build and start the generic web and backend images behind the local same-origin gateway:

```bash
docker compose up --build -d
open http://localhost:3000
```

The services are:

- `scribeaid-gateway`: exposes port 3000 and routes web, `/api`, and `/ws` traffic.
- `scribeaid-web`: serves the static browser application.
- `scribeaid-backend`: serves FastAPI on internal port 8000 and optional host port 8099.
- `scribeaid-asr`: optional local transcription service enabled by the `local-asr` profile.

The web image is built without API or WebSocket hostnames. Set `API_URL` and `WEBSOCKET_URL` as
Docker build arguments only when an explicit cross-origin build is required.

## Smoke test

```bash
make smoke-compose
```

The smoke command uses ports 13000 and 18099 by default, waits for healthy containers, verifies the
web application and `/api/health`, and confirms that the browser opens
`ws://127.0.0.1:13000/ws/transcribe`. The stack is removed afterward.

The browser check uses Playwright Chromium, Google Chrome on macOS, or the executable configured in
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Set `SMOKE_KEEP_STACK=1` to leave the containers running after the check.

## Local transcription

```bash
make build-asr   # the ASR image is not published
TRANSCRIPTION_BASE_URL=http://scribeaid-asr:8000/v1 \
  docker compose --profile local-asr up -d
```

The ASR profile is intentionally disabled by default because it downloads a large model and needs
substantially more memory than the web and backend services.

## Published images

The repository publishes these application images from `main`, tagged `sha-<short commit>` and
`latest`:

- `ghcr.io/reportaid/scribeaid-web`
- `ghcr.io/reportaid/scribeaid-backend`

The ASR image is not published; build it with `make build-asr`.

This local stack builds the web image with `DATA_STORAGE=local` and runs the backend without a
database or login, so data stays in each browser. For a real deployment with PostgreSQL and a
login proxy see [deployment.md](deployment.md).

Routing remains an environment concern: use the Compose gateway locally and the deployment's
ingress or reverse proxy elsewhere.
