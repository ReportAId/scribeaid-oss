# Deployment

How to run ScribeAId for real users: images, database, login, routing and configuration. For how
the pieces fit together see [architecture.md](architecture.md); for a local try-out see
[docker.md](docker.md).

## What you deploy

| Piece          | Image / software                            | Notes                                                  |
| -------------- | ------------------------------------------- | ------------------------------------------------------ |
| Web            | `ghcr.io/reportaid/scribeaid-web:<tag>`     | Static files on port 3000                              |
| Backend        | `ghcr.io/reportaid/scribeaid-backend:<tag>` | FastAPI on port 8000 (`PORT`), includes ffmpeg         |
| Database       | PostgreSQL 15+                              | Clinical data; one database, migrated with Alembic     |
| Login proxy    | e.g. oauth2-proxy + your identity provider  | Authenticates users and forwards identity headers      |
| Reverse proxy  | any (Traefik, Nginx, an ingress…)           | One origin: `/api` and `/ws` → backend, the rest → web |
| LLM provider   | an OpenAI-compatible API                    | Report generation; transcription unless self-hosted    |
| ASR (optional) | built from `asr/` (`make build-asr`)        | Self-hosted MedWhisper transcription, see the README   |

Images are published from `main` by `.github/workflows/deploy.yml` with tags `sha-<short commit>`
and `latest`. Pin a `sha-` tag in production, so that a deploy is an explicit change you can
roll back.

```mermaid
graph LR
  U[Browser] --> RP[Reverse proxy]
  RP -->|auth check| LP[Login proxy]
  RP -->|/api, /ws + identity headers| B[Backend]
  RP -->|/| W[Web]
  B --> PG[(PostgreSQL)]
  B --> L[LLM provider]
```

## 1. Database

Create a database and a user for ScribeAId, then apply the migrations **before each backend
release starts**:

```bash
# With the backend image, same environment as the backend:
docker run --rm -e STORAGE_MODE=postgres -e DATABASE_URL=... \
  ghcr.io/reportaid/scribeaid-backend:<tag> alembic upgrade head
```

On Kubernetes, run it as an init container of the backend Deployment, or as a Job before the
rollout. Migrations are forward-only in normal operation: rolling the backend image back does not
drop the tables added by a newer migration, and older images ignore them.

Back up the database like any clinical system: it holds patients, visits and reports. The browser
keeps nothing that cannot be lost, except the audio backup of a visit in progress.

## 2. Login and identity

The backend does not log users in. It reads the signed-in user from headers set by a login proxy
(`AUTH_MODE=trusted_proxy`):

| Header (default name)    | Content                                              | Setting               |
| ------------------------ | ---------------------------------------------------- | --------------------- |
| `X-Auth-Request-Subject` | Stable user id from the identity provider (required) | `AUTH_SUBJECT_HEADER` |
| `X-Auth-Request-Email`   | Email (optional, shown in the app)                   | `AUTH_EMAIL_HEADER`   |
| `X-Auth-Request-User`    | Display name (optional)                              | `AUTH_NAME_HEADER`    |

With oauth2-proxy as a forward-auth endpoint, its `--set-xauthrequest` headers are exactly these.
The subject comes as `X-Auth-Request-User`, so set `AUTH_SUBJECT_HEADER=X-Auth-Request-User`, and
pass the headers through with your reverse proxy's forward-auth configuration
(`authResponseHeaders` in Traefik).

**Security:** anyone who can reach the backend directly can send these headers and become any
user. Expose the backend only through the reverse proxy, and make sure the proxy overwrites or
strips these headers on incoming requests. On Kubernetes, a NetworkPolicy that only allows the
proxy to reach the backend is a good second line.

Each identity (`AUTH_ISSUER` + subject) gets its own account on first sign-in, and accounts never
see each other's data. A user can delete their account and all its data from Impostazioni →
"Elimina tutti i dati".

## 3. Routing

Serve everything on one origin:

| Path     | Goes to       | Proxy settings                                                                                            |
| -------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| `/api/*` | backend :8000 | body size ≥ 100 MB (full-visit audio backup); read timeout ≥ 300 s (a long visit's report takes ~1.5 min) |
| `/ws/*`  | backend :8000 | WebSocket upgrade; read timeout ≥ 1 h (a visit can be long)                                               |
| `/*`     | web :3000     | —                                                                                                         |

Keep the backend's `API_PREFIX` empty: the backend already serves its routes under `/api`. Build the
web image without `API_URL` and `WEBSOCKET_URL` for this same-origin setup.
[`docker/nginx.conf`](../docker/nginx.conf) is a working example of these rules.

## 4. Configuration

### Backend (runtime environment)

| Variable                                                            | Default             | Notes                                                                       |
| ------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| `STORAGE_MODE`                                                      | `local`             | `postgres` in production (`local` = no database, data API disabled)         |
| `DATABASE_URL`                                                      | —                   | `postgresql+psycopg://user:password@host:5432/db`                           |
| `DATABASE_POOL_SIZE`, `DATABASE_MAX_OVERFLOW`                       | `5`, `10`           | Connections per backend process                                             |
| `DATABASE_POOL_TIMEOUT_SECONDS`, `DATABASE_CONNECT_TIMEOUT_SECONDS` | `30`, `5`           |                                                                             |
| `AUTH_MODE`                                                         | `disabled`          | `trusted_proxy` in production                                               |
| `AUTH_ISSUER`                                                       | —                   | Required with `trusted_proxy`, e.g. your identity provider's URL            |
| `AUTH_SUBJECT_HEADER`, `AUTH_EMAIL_HEADER`, `AUTH_NAME_HEADER`      | see above           | Header names                                                                |
| `OPENAI_API_KEY`                                                    | —                   | Key for the LLM provider                                                    |
| `OPENAI_BASE_URL`                                                   | OpenAI              | Any OpenAI-compatible endpoint (must support the Responses API, see README) |
| `OPENAI_REPORT_MODEL`                                               | `gpt-5`             | Report generation                                                           |
| `OPENAI_REASONING_EFFORT`                                           | `low`               | For reasoning models                                                        |
| `OPENAI_VISIT_CHECK_MODEL`                                          | `gpt-4.1-mini`      | Guardrail that classifies visit / dictation / not a visit                   |
| `OPENAI_MODEL`                                                      | `gpt-4.1`           | Patient summary and other helpers                                           |
| `OPENAI_TRANSCRIPTION_MODEL`                                        | `gpt-4o-transcribe` | Speech-to-text model                                                        |
| `TRANSCRIPTION_BASE_URL`, `TRANSCRIPTION_API_KEY`                   | —                   | Send transcription to a self-hosted ASR instead (see README)                |
| `API_PREFIX`                                                        | empty               | Leave empty                                                                 |
| `PORT`                                                              | `8000`              |                                                                             |

Keep secrets (`OPENAI_API_KEY`, the database password) in your secret store, not in the image or
in plain manifests.

### Web (build arguments)

The web image is static: its settings are fixed when the image is built.

| Build argument  | Default  | Notes                                                                                         |
| --------------- | -------- | --------------------------------------------------------------------------------------------- |
| `DATA_STORAGE`  | `server` | `server`: data in PostgreSQL through `/api/v1`. `local`: browser localStorage, for demos only |
| `API_URL`       | empty    | Only for a cross-origin setup; empty means same origin (`/api`)                               |
| `WEBSOCKET_URL` | empty    | Same, for the transcription socket                                                            |

The published images use the defaults.

## 5. Check a deployment

```bash
curl -s https://<host>/api/health   # backend up
curl -s https://<host>/api/ready    # backend can reach the database (503 otherwise)
```

Then, signed in:

1. The first visit asks for the doctor's name (Anagrafica Dottore).
2. Record a short visit: text appears while recording, the report is created after Stop.
3. Open the app in a private window, sign in again: the visit and report are still there.
4. Sign in with a second account: it sees none of the first account's data.

Use the browser's DevTools on the visit page to confirm that the WebSocket to `/ws/transcribe`
stays open and that `POST /api/report/generate` succeeds.

## 6. Upgrade and roll back

1. Read the release notes (the merged PRs) for configuration changes.
2. Run the migrations (`alembic upgrade head`).
3. Roll out the new backend and web images, with the same `sha-` tag for both.
4. Check as above.

To roll back, deploy the previous tag. The database keeps any newer tables, which older images
ignore.

## Running without a database (demos)

Build the web image with `--build-arg DATA_STORAGE=local` and run the backend with the default
`STORAGE_MODE=local` and `AUTH_MODE=disabled`. Everything is stored in each browser, nothing is
shared between devices, and there is no login. The local Compose stack does exactly this
([docker.md](docker.md)). Do not use it for real patient data.
