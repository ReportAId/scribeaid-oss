# Communication & Configuration

This document describes how the Electron app (ReportScribe App) communicates with the Python backend, over both HTTP and WebSocket, and how to configure endpoints consistently for development, Docker, and production.

## Overview

- HTTP base: All REST endpoints are served by the backend FastAPI on `http://<host>:<port>`
- WebSocket endpoint: Real-time streaming transcription at `/ws/transcribe`
- Both the web and desktop builds share one client layer in `app/shared/browser/src`:
  - Streaming transcription: `transcription/provider.ts`, which opens the socket at
    `__WEBSOCKET_URL__ + "/transcribe"`
  - Audio capture and chunking: `audio/`
  - The desktop build wraps the same web app; `app/desktop/src/main` and `src/preload` add the
    Node-side APIs on top rather than reimplementing the clients.

## Environment Variables

Define the backend base URL once and use it for both HTTP and WebSocket.

- HTTP_URL: Canonical HTTP base (Electron/Node or runtime)
- WS_URL: Canonical WS base (Electron/Node or runtime)
- VITE_HTTP_URL: Frontend build-time HTTP base (Vite)
- VITE_WS_URL: Frontend build-time WS base (Vite)
- PORT: Backend listen port (defaults to 8000 inside container; compose maps 8099:8000).

Resolution order:
- Electron main/services (Node):
  - HTTP: `HTTP_URL` → `http://localhost:8099`
  - WS: `WS_URL` (required, no derivation)
- Standalone frontend (Vite/browser):
  - HTTP: `VITE_HTTP_URL` → runtime `HTTP_URL` → `http://localhost:8099`
  - WS: `VITE_WS_URL` → runtime `WS_URL` (no derivation)

## Endpoints

HTTP (FastAPI):
- GET `/` → health
- POST `/config/update`
- GET `/connection/test`
- POST `/audio/transcribe`
- POST `/audio/process`
- POST `/transcription/process`
- POST `/transcription/structured-data-lazy`
- POST `/transcription/reprocess`
- POST `/text/extract-structured-data`
- POST `/report/generate`
- POST `/text/summarize`
- POST `/page/analyze`
- POST `/fields/map`
- POST `/visit/template`
- POST `/visit/guidelines`

WebSocket:
- `/ws/transcribe` (text messages with JSON)
  - Client → `{ type: "audio_chunk", audio: "<base64-wav>" }`
  - Client → `{ type: "stop" }`
  - Server → `{ type: "transcription_chunk", text, accumulated }`
  - Server → `{ type: "final_transcription", text }`
  - Server → `{ type: "error", message }`

## Chunking Standard

- Audio is sent in roughly 4-second chunks. Capture and chunking live in
  `app/shared/browser/src/audio/`, shared by the web and desktop builds — the SoX-based path in
  the old Electron main process is gone.
- The backend buffers the chunks and transcribes them as they arrive, which is what makes the
  transcript appear during the visit rather than after it.

## Docker and Local Development

docker-compose.local-build.yml:
- Web (standalone) service builds with Vite and injects:
  - `VITE_BACKEND_URL=http://host.docker.internal:8099` (default)
- Backend service exposes `8000` and is published as `8099` on the host.

Running locally (no Docker) — see `make help` for the full list:
- Backend and web together: `make dev`
- Backend only: `make dev-backend` (port 8099)
- Web only: `make dev-web` (port 3001)
- Electron shell: `make dev-desktop`

The shared workspace packages must be built before web or desktop can resolve their
types — `make install` does this, or run `make build-shared` on its own.

## TLS/Reverse Proxies

If serving behind HTTPS, set `BACKEND_URL`/`VITE_BACKEND_URL` to an `https://` URL. The clients will automatically convert to `wss://` for WebSockets.

Examples:
- `BACKEND_URL=https://api.example.com`
- Frontend uses `wss://api.example.com/ws/transcribe` automatically.

## Notes

- Avoid hardcoding `http://` or `ws://` in code. Always derive WS base from HTTP base.
- Prefer `BACKEND_URL` as the single source of truth in Electron/Node environments, and `VITE_BACKEND_URL` for the browser build.


