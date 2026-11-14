# Production with Docker Compose

[`docker-compose.prod.yml`](../docker-compose.prod.yml) runs ScribeAId on a single host with
HTTPS, login through your identity provider and PostgreSQL. All settings live in `.env`. For other
platforms (e.g. Kubernetes) see [deployment.md](deployment.md); for sizing see
[requirements.md](requirements.md).

```mermaid
graph LR
  U[Browser] -->|HTTPS :443| C[Caddy]
  C -->|login check| O[oauth2-proxy]
  O -.->|OIDC| IdP[Identity provider]
  C -->|/api, /ws| B[Backend]
  C -->|/| W[Web]
  M[migrate] --> PG
  B --> PG[(PostgreSQL)]
  B --> A[ASR, optional]
```

Only Caddy publishes ports (80 and 443). It gets the certificate from Let's Encrypt, sends every
request except `/api/health`, `/api/ready` and `/oauth2/*` through oauth2-proxy, drops any
`X-Auth-Request-*` header sent by clients and passes the signed-in user to the backend. The
`migrate` service applies database migrations before the backend starts.

## Prerequisites

- A Linux host (x86-64 or arm64) with Docker Engine and the Compose plugin.
- A domain name pointing to the host, with ports 80 and 443 reachable from the internet (Let's
  Encrypt checks port 80).
- An OpenID Connect provider and a confidential client registered with the redirect URI
  `https://<your domain>/oauth2/callback`, for example
  [Google Workspace](https://developers.google.com/identity/openid-connect/openid-connect),
  [Microsoft Entra ID](https://learn.microsoft.com/entra/identity-platform/v2-protocols-oidc),
  [Keycloak](https://www.keycloak.org/docs/latest/server_admin/#_oidc_clients) or
  [Authentik](https://docs.goauthentik.io/docs/add-secure-apps/providers/oauth2/). The ID token
  must carry a verified `email` claim.
- An API key for your AI provider (see [Data sovereignty](../README.md#data-sovereignty)).

## Install

1. Get the repository files (the Compose file reads `docker/Caddyfile`):
   `git clone https://github.com/ReportAId/scribeaid-oss.git && cd scribeaid-oss`
2. `cp .env.production.example .env`
3. Fill in the values marked `REQUIRED` in `.env`; the comments say how to generate the secrets.
4. `docker compose -f docker-compose.prod.yml up -d`
5. Open `https://<your domain>`, sign in, record a short visit and reopen it from another browser.

`docker compose -f docker-compose.prod.yml ps` shows the state; every service should be `healthy`
and `migrate` `exited (0)`.

**Behind an existing TLS terminator** (load balancer, reverse proxy): set `SCRIBEAID_DOMAIN=:80`,
`SCRIBEAID_PUBLIC_URL=https://<your domain>` and, if port 80 is taken, `SCRIBEAID_HTTP_PORT`.
Forward all traffic, including WebSocket upgrades on `/ws`, to that port.

**On-premise transcription (optional)**: by default ScribeAId sends audio to a hosted
speech-to-text API. To keep it on the host instead, run the optional `asr/` server with
[MedWhisper](../README.md#medwhisper-a-separate-open-source-model), a separate open-source model:
set `COMPOSE_PROFILES=asr` and `TRANSCRIPTION_BASE_URL=http://scribeaid-asr:8000/v1` in `.env`.
The first start downloads the model (~3 GB on disk) into the `asr-models` volume. It needs much
more hardware than ScribeAId itself; see [requirements.md](requirements.md#optional-self-hosted-speech-to-text)
and [asr/README.md](../asr/README.md). The ASR image is published with every release; to use one
built from source, run `make build-asr` and set `SCRIBEAID_ASR_IMAGE=scribeaid-asr:local`.

## Upgrade

Read the release notes, back up the database, then:

```bash
# set SCRIBEAID_VERSION to the new release in .env
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

`migrate` runs again before the new backend starts. To roll back, set the previous version and run
`up -d` again: older images ignore newer tables.

## Backup

The `scribeaid-postgres-data` volume holds all clinical data (patients, visits, reports). Dump it
regularly and keep the dumps encrypted, off the host, under the same rules as clinical records:

```bash
docker compose -f docker-compose.prod.yml exec -T scribeaid-postgres \
  pg_dump -U scribeaid -d scribeaid -Fc > scribeaid-$(date +%F).dump
```

To restore, stop the backend (`stop scribeaid-backend`), run
`pg_restore -U scribeaid -d scribeaid --clean` the same way with the dump on stdin, then `up -d`. The `caddy-data` volume holds the certificates; it is recreated if
lost.

## Not included

- Monitoring, alerting and off-host backups: point your tools at `/api/ready` and schedule the
  dump above.
- High availability: one host, one database. For more, see [deployment.md](deployment.md).
- The identity provider itself and user management: users are allowed by `OIDC_EMAIL_DOMAINS` and
  by your provider's own access rules.
- A firewall: allow only ports 80 and 443 (and your SSH) to the host.

`make smoke-prod-compose` runs this stack end to end with a local test identity provider (Dex,
from [`docker/test/`](../docker/test)); set `SCRIBEAID_WEB_IMAGE` and `SCRIBEAID_BACKEND_IMAGE` to
test images you built. It is not part of an installation.
