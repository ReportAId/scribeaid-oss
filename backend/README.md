# ReportAId Backend (FastAPI)

FastAPI service providing API endpoints equivalent to the Electron app's `openai-service.js`.

## Setup

1. Install deps with uv:

```bash
uv sync
```

2. Set environment variables for the AI features you use (shell):

```bash
 export OPENAI_API_KEY=sk-...
 export OPENAI_MODEL=gpt-4o-mini
```

Or put them inside `.env`

```bash
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

3. Run server (uv):

```bash
uv run uvicorn main:app --host 0.0.0.0 --port 8099 --reload
```

Or use Makefile targets:

```bash
make sync
make dev       # or: make run
```

The service and its probes start without environment variables. Text-generation endpoints require
`OPENAI_API_KEY`. Transcription can run without it when `TRANSCRIPTION_BASE_URL` is configured.

## Environment

| Variable                           | Default                                         | Purpose                                                                                        |
| ---------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `PORT`                             | `8000` in the container, `8099` in the Makefile | HTTP listen port used by the launch command.                                                   |
| `API_PREFIX`                       | empty                                           | ASGI root path when the service is mounted behind a path-aware proxy.                          |
| `OPENAI_API_KEY`                   | empty                                           | API key used by report generation and by transcription when no separate service is configured. |
| `OPENAI_BASE_URL`                  | OpenAI                                          | Base URL for an OpenAI-compatible text-generation service.                                     |
| `OPENAI_MODEL`                     | `gpt-4.1`                                       | Default text model.                                                                            |
| `OPENAI_REPORT_MODEL`              | `gpt-5`                                         | Structured report model.                                                                       |
| `OPENAI_AGENT_MODEL`               | `OPENAI_MODEL`                                  | Browser-agent model.                                                                           |
| `OPENAI_GUIDELINES_MODEL`          | `OPENAI_MODEL`                                  | Visit-guidelines model.                                                                        |
| `OPENAI_REASONING_EFFORT`          | `low`                                           | Reasoning effort sent to models that support it.                                               |
| `OPENAI_VISIT_CHECK_MODEL`         | `gpt-4.1-mini`                                  | Checks the transcription is a visit before writing a report (`visit_guard.py`).                |
| `OPENAI_TRANSCRIPTION_MODEL`       | `gpt-transcribe`                                | Speech-to-text model.                                                                          |
| `REPORT_HEADER`                    | empty                                           | Report header for everyone on the deployment (`\n` for new lines); empty: per doctor.          |
| `REPORT_LOGO_URL`                  | empty                                           | Report logo for everyone (`https://` or `data:image/` URL); either variable fixes both.        |
| `TRANSCRIPTION_BASE_URL`           | empty                                           | Base URL for a separate OpenAI-compatible speech-to-text service.                              |
| `TRANSCRIPTION_API_KEY`            | `OPENAI_API_KEY` or `local`                     | API key for the separate speech-to-text service.                                               |
| `STORAGE_MODE`                     | `local`                                         | Persistence mode: `local` or `postgres`.                                                       |
| `DATABASE_URL`                     | empty                                           | SQLAlchemy PostgreSQL URL; required only in `postgres` mode.                                   |
| `DATABASE_POOL_SIZE`               | `5`                                             | Number of persistent connections in the SQLAlchemy pool.                                       |
| `DATABASE_MAX_OVERFLOW`            | `10`                                            | Additional temporary connections allowed above the pool size.                                  |
| `DATABASE_POOL_TIMEOUT_SECONDS`    | `30`                                            | Maximum wait for a pooled connection.                                                          |
| `DATABASE_CONNECT_TIMEOUT_SECONDS` | `5`                                             | Maximum wait when opening a PostgreSQL connection.                                             |
| `AUTH_MODE`                        | `disabled`                                      | Authentication mode: `disabled` or `trusted_proxy`.                                            |
| `AUTH_ISSUER`                      | empty                                           | Canonical issuer used with trusted proxy identities.                                           |
| `AUTH_SUBJECT_HEADER`              | `X-Auth-Request-Subject`                        | Trusted proxy header carrying the stable external subject.                                     |
| `AUTH_EMAIL_HEADER`                | `X-Auth-Request-Email`                          | Trusted proxy header carrying the current email, if available.                                 |
| `AUTH_NAME_HEADER`                 | `X-Auth-Request-User`                           | Trusted proxy header carrying the current display name, if available.                          |

All variables are optional at process startup. Configuration for persistence and authentication is
introduced only when those modes are enabled.

## Probes

- `GET /health` and `GET /api/health` are liveness probes. They do not call OpenAI or other external
  dependencies.
- `GET /ready` and `GET /api/ready` are readiness probes. They return HTTP 503 when a registered
  runtime dependency is unavailable.

No dependency checks are registered in the default local mode. Optional adapters should register a
check only when their mode is enabled; for example, PostgreSQL mode can register a `database` check.

## PostgreSQL mode

Apply migrations before serving traffic:

```bash
export STORAGE_MODE=postgres
export DATABASE_URL=postgresql+psycopg://scribeaid:scribeaid@localhost:5432/scribeaid
uv run alembic upgrade head
uv run uvicorn main:app --host 0.0.0.0 --port 8099
```

The repository includes a Compose override for generic PostgreSQL development:

```bash
docker compose -f docker-compose.yml -f docker-compose.postgres.yml up -d scribeaid-postgres
docker compose -f docker-compose.yml -f docker-compose.postgres.yml run --rm scribeaid-backend alembic upgrade head
docker compose -f docker-compose.yml -f docker-compose.postgres.yml up scribeaid-gateway
```

Run `scripts/smoke-postgres.sh` to build the backend, exercise a full migration
downgrade/upgrade cycle and verify database readiness. The base `docker-compose.yml` continues to
use local mode and does not start PostgreSQL.

In `trusted_proxy` mode the application trusts the configured headers only from the proxy boundary.
The stable identity key is `(issuer, subject value from AUTH_SUBJECT_HEADER)`, not email. The first authenticated
request provisions an account, user and external identity; later requests update mutable profile
fields without creating another account. `GET /api/auth/me` exposes the resolved generic identity
context for smoke testing.

## Endpoints (selection)

- GET `/health` and `/ready` (also available under `/api`)
- POST `/audio/transcribe` (multipart: file)
- POST `/audio/process` (multipart: file, doctorNotes, domInfo JSON string)
- POST `/transcription/process`
- POST `/transcription/structured-data-lazy`
- POST `/transcription/reprocess`
- POST `/text/extract-structured-data`
- POST `/report/generate`
- POST `/text/summarize`
- POST `/page/analyze`
- POST `/agent/fill`
- POST `/notes/compose`
- POST `/patient/summary`
- POST `/visit/template`
- POST `/visit/guidelines`
