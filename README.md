# ScribeAId

An open-source clinical scribe. ScribeAId records a doctor–patient visit, transcribes it, and
generates a structured medical report that the clinician reviews and edits before signing.

It runs as a web application or as a desktop app, backed by a Python transcription and
report-generation service.

> [!IMPORTANT]
> ScribeAId is **not a certified medical device**. It has no CE mark under EU MDR and must not be
> used to make diagnostic or therapeutic decisions. Every generated report requires review and
> approval by a qualified clinician. If you deploy it with real patient data you are the data
> controller: see [docs/privacy.md](docs/privacy.md) before you start.

## How it works

```mermaid
graph LR
  subgraph Client
    Web[Web app]
    Desktop[Desktop app<br/>Electron]
  end

  Backend[Backend<br/>FastAPI]
  LLM[LLM provider]

  Web -->|audio stream| Backend
  Desktop -->|audio stream| Backend
  Backend -->|transcription| LLM
  Backend -->|report generation| LLM
```

The frontend is shared between the web and desktop builds. Platform-specific behaviour (audio
capture, storage) is routed through service classes so the browser can use `MediaRecorder` and
`localStorage` while the desktop build can override them with Node APIs.

## Repository layout

| Path | What it is |
| --- | --- |
| `app/web` | The frontend — runs in a browser or inside Electron |
| `app/desktop` | Electron shell hosting the web app with Node API access |
| `app/shared/*` | Types and service classes shared across platforms |
| `backend` | FastAPI service: transcription and report generation |
| `docs` | Deployment, Docker, and privacy documentation |

## Requirements

- [Node.js 24](https://nodejs.org/en/download/)
- [pnpm 10](https://pnpm.io/installation) — workspace management
- [uv](https://docs.astral.sh/uv/) — Python dependency management
- [Docker](https://www.docker.com/get-started) — production builds
- An API key for an OpenAI-compatible provider

## Quickstart

```bash
git clone https://github.com/ReportAId/scribeaid-oss.git
cd scribeaid-oss
cp .env.example .env     # then add your OPENAI_API_KEY
make dev
```

`make dev` starts the backend on port 8099 and the web app on port 3001.
Open http://localhost:3001.

Run the two halves separately if you prefer:

```bash
make dev-backend    # uv sync && uvicorn on :8099
make dev-web        # pnpm install && vite on :3001
make dev-desktop    # Electron shell
```

## Testing

```bash
make test           # backend pytest + web Playwright suites
make lint           # eslint + typecheck across the workspace
```

The test fixtures are synthetic: audio samples are recorded scripted phrases and patient
identities use the canonical Italian placeholder codes (`RSSMRA85M01H501U`). **Never commit real
recordings, reports, or patient databases** — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Configuration

All settings are environment variables; see [.env.example](.env.example) for the full list.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | **Required.** Provider credentials |
| `OPENAI_MODEL` | `gpt-4.1` | General-purpose model |
| `OPENAI_REPORT_MODEL` | `gpt-5` | Report generation |
| `OPENAI_TRANSCRIPTION_MODEL` | `gpt-4o-transcribe` | Speech-to-text |
| `API_URL` | `http://localhost:8099` | Backend URL used by the frontend |
| `WEBSOCKET_URL` | `ws://localhost:8099` | Streaming transcription socket |

## Deployment

Container images are published to GHCR and orchestrated with Compose:

```bash
docker compose up -d
```

See [docs/deployment.md](docs/deployment.md) and [docs/docker.md](docs/docker.md).

## Contributing

Bug reports and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) for the
development workflow and the rules on handling clinical data. Security issues go to
[SECURITY.md](SECURITY.md) — please do not open a public issue for those.

## License

See [LICENSE](LICENSE).
