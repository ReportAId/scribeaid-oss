# Deployment

How to run ScribeAId for real users. For how it works inside see
[architecture.md](architecture.md); to try it locally see [docker.md](docker.md).
For a single server with Docker Compose, follow [production.md](production.md): it sets up
everything below from one `.env` file.

## What you need

Sizing (CPU, RAM, GPU, disk) and supported platforms are in [requirements.md](requirements.md).

- The images `ghcr.io/reportaid/scribeaid-web:<tag>` (static, port 3000) and
  `ghcr.io/reportaid/scribeaid-backend:<tag>` (port 8000). Pin a release version (`0.1.0`) or a
  `sha-<commit>` tag; use the same tag for both. See [Releases](docker.md#releases).
- PostgreSQL 15+.
- A login proxy, e.g. [oauth2-proxy](https://oauth2-proxy.github.io/oauth2-proxy/) with your
  identity provider.
- A reverse proxy with **HTTPS**: browsers only give microphone access to secure pages.
- Your choice of AI providers: speech-to-text in the cloud or on-premise (MedWhisper), report
  generation with a large cloud model or, after an evaluation, on-premise. See
  [Data sovereignty](../README.md#data-sovereignty).

```mermaid
graph LR
  U[Browser] -->|HTTPS| RP[Reverse proxy]
  RP -->|login check| LP[Login proxy]
  RP -->|/api, /ws| B[Backend]
  RP -->|/| W[Web]
  B --> PG[(PostgreSQL)]
  B --> L[LLM provider]
```

## Routing and login

Everything is served on one origin, and **every path requires login** except the health checks:

| Path                        | To            | Login | Notes                                                      |
| --------------------------- | ------------- | ----- | ---------------------------------------------------------- |
| `/oauth2/*`                 | login proxy   | —     | Sign-in, callback, sign-out                                |
| `/api/health`, `/api/ready` | backend :8000 | no    | For monitoring                                             |
| `/api/*`, `/ws/*`           | backend :8000 | yes   | Body ≥ 100 MB, timeout ≥ 300 s; WebSocket upgrade on `/ws` |
| `/*`                        | web :3000     | yes   |                                                            |

The backend trusts the identity headers the login proxy adds (`AUTH_MODE=trusted_proxy`) and only
checks them on `/api/v1`. So **the backend must only be reachable through the reverse proxy**, and
the proxy must drop those headers from incoming requests. On Kubernetes, add a NetworkPolicy.

With oauth2-proxy (`--set-xauthrequest`, headers forwarded by the reverse proxy):

```bash
AUTH_MODE=trusted_proxy
AUTH_ISSUER=https://your-idp.example        # part of each user's identity: don't change it later
AUTH_SUBJECT_HEADER=X-Auth-Request-User      # the provider's stable user id
AUTH_EMAIL_HEADER=X-Auth-Request-Email
AUTH_NAME_HEADER=X-Auth-Request-Preferred-Username
```

Each identity gets its own account on first sign-in; accounts never see each other's data. Logout
goes to `/oauth2/sign_out`. [`docker/nginx.conf`](../docker/nginx.conf) shows the routing (without
login).

## Database

Create a database owned by the ScribeAId user (on PostgreSQL 15+ a user that does not own the
database cannot create tables in `public`). Before starting a new release, apply the migrations
once, with the same environment as the backend:

```bash
docker run --rm -e STORAGE_MODE=postgres -e DATABASE_URL=... \
  ghcr.io/reportaid/scribeaid-backend:<tag> alembic upgrade head
```

On Kubernetes, run it as a Job (or an init container with a single replica). Back up the database:
it holds patients, visits and reports.

## Configuration

Backend environment (all variables and defaults are in the README):

| Variable                                            | Production value                                     |
| --------------------------------------------------- | ---------------------------------------------------- |
| `STORAGE_MODE`, `DATABASE_URL`                      | `postgres`, `postgresql+psycopg://user:pass@host/db` |
| `AUTH_*`                                            | see above                                            |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`                 | your provider; keep the key in a secret store        |
| `OPENAI_REPORT_MODEL`, `OPENAI_TRANSCRIPTION_MODEL` | optional, to change models                           |
| `API_PREFIX`                                        | leave empty                                          |

The web image is configured at build time: the published images use `DATA_STORAGE=server` (data in
PostgreSQL) and same-origin URLs. Build with `--build-arg DATA_STORAGE=local` only for demos.

## Privacy notes

- **Logs**: the backend does not log transcripts or reports, but access logs record URLs and client
  IPs. Keep them under the same retention rules as clinical data.
- **LLM provider**: report generation asks the provider not to store responses (`store=false`);
  retention for abuse monitoring depends on your contract (e.g. zero data retention). See
  [Data sovereignty](../README.md#data-sovereignty) and [privacy.md](privacy.md).
- **Browser**: on shared workstations, logout clears what the browser keeps (caches and the audio
  backup of an unfinished visit).

## Check, upgrade, roll back

After a deploy: `/api/ready` returns 200 (it checks the database connection); sign in, record a
short visit, and reopen it from another browser.

To upgrade: run the migrations, then roll out both images with the new tag. To roll back, deploy the
previous tag **without** running migrations: the database keeps the newer tables, and older images
ignore them.
