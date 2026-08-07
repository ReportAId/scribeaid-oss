# Communication & Configuration

ScribeAId uses one browser origin for the web application, HTTP API and streaming transcription.
The same shared client layer is used by the browser and Electron builds.

## Endpoint resolution

Browser builds resolve endpoints in this order:

1. Use the explicit `API_URL` or `WEBSOCKET_URL` value supplied at build time.
2. Without overrides, send HTTP requests to same-origin `/api`.
3. Without overrides, open `/ws/transcribe` on the current host, using `ws:` for HTTP pages and
   `wss:` for HTTPS pages.

Electron pages loaded through `file://` retain the local defaults `http://localhost:8099` and
`ws://localhost:8099`. Do not bake deployment-specific hostnames into generic container images.

## Endpoints

The FastAPI backend exposes REST endpoints both at their legacy root paths and under `/api`.
Streaming transcription is available at `/ws/transcribe`.

The main operational endpoints are:

- `GET /api/health` for liveness.
- `GET /api/ready` for readiness.
- `POST /api/report/generate` for report generation.
- `POST /api/transcription/process` for transcription processing.
- `WS /ws/transcribe` for streaming transcription.

## Local development

`make dev` runs Vite on port 3001 and FastAPI on port 8099. Vite proxies `/api` and `/ws` to the
backend; override that target with `DEV_BACKEND_URL` when needed.

## Docker Compose

The local Compose stack builds the web and backend images without endpoint overrides. Nginx exposes
port 3000 and routes `/api` and `/ws` to the backend while sending all other paths to the static web
container. This mirrors the same-origin contract expected from an ingress in a deployed system.

Run `make smoke-compose` to build the images and verify the web page, `/api/health`, and the actual
WebSocket URL opened by the browser.

## TLS proxies

Forward the original scheme and support WebSocket upgrades. When the page is served over HTTPS the
browser automatically uses `wss://<current-host>/ws/transcribe`.
