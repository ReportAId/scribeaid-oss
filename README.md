<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/scribeaid-logo-dark.png">
    <img alt="ScribeAId" src="docs/assets/scribeaid-logo.png" width="360">
  </picture>
</p>

# ScribeAId

An open-source clinical scribe. ScribeAId records a doctor–patient visit, transcribes it, and
generates a structured medical report that the clinician reviews and edits before signing.

It adapts to how you want to run it: install it on your own infrastructure, and connect it to the
speech-to-text and language models you choose — in the cloud or on your own hardware.

**ScribeAId and MedWhisper are two different things.** ScribeAId is the application in this
repository. [MedWhisper](#medwhisper-a-separate-open-source-model) is a separate open-source
speech recognition model that we publish on Hugging Face. ScribeAId does not need it: by default
it transcribes through any OpenAI-compatible speech-to-text API. MedWhisper is one way to keep
transcription on your own hardware, through the optional [`asr/`](asr/) server.

## Why ScribeAId

**Modular — take only the parts you need.** The web app, the desktop shell, the backend and the
transcription service are separate components behind stable interfaces. Run the whole thing, or
use the backend on its own as a report-generation API, or run [`asr/`](asr/) by itself as a
drop-in OpenAI-compatible transcription endpoint for a product that has nothing to do with this
one.

**Runs where you want, with the models you want.** The app, the backend and the database install
on your premises or in your own cloud. Each AI step is a setting, not a dependency:

| Step              | Designed for             | Your options                                                                                                                                            |
| ----------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Speech-to-text    | Cloud or on-premise      | Any OpenAI-compatible API, or [MedWhisper](#medwhisper-a-separate-open-source-model) on your hardware, so audio never leaves your network |
| Report generation | Cloud, with large models | Any OpenAI-compatible provider, including EU-resident ones; on-premise models after an evaluation                                                       |

See [Data sovereignty](#data-sovereignty).

**Near real-time.** Audio streams to the backend in chunks over a websocket and comes back as text
while the visit is still going on. ScribeAId itself runs on a small server; self-hosted
transcription has its own hardware needs. See [requirements](docs/requirements.md).

**Open source throughout.** ScribeAId's code is under AGPL-3.0. MedWhisper, the separate speech
recognition model, is published openly on Hugging Face under the same licence rather than hidden
behind an API. No trial tier, no per-seat licence, no vendor holding your clinical data. The
single dependency you supply yourself is the LLM used for report generation.

## How it works

```mermaid
graph LR
  subgraph Client
    Web[Web app]
    Desktop[Desktop shell<br/>Electron, experimental]
  end

  Proxy[Login proxy]
  Backend[Backend<br/>FastAPI]
  DB[(PostgreSQL)]
  LLM[LLM provider]
  ASR[asr/, optional<br/>e.g. MedWhisper<br/>self-hosted]

  Web -->|audio stream, data API| Proxy
  Desktop -.->|loads the web app| Proxy
  Proxy -->|identity headers| Backend
  Backend -->|patients, visits, reports| DB
  Backend -->|transcription| LLM
  Backend -.->|transcription, self-hosted| ASR
  Backend -->|report generation| LLM
```

Transcription goes to the LLM provider by default, or to a self-hosted
[MedWhisper](#medwhisper-a-separate-open-source-model) instance when
`TRANSCRIPTION_BASE_URL` is set — in which case the audio never leaves your infrastructure.

Clinical data (doctors' settings, templates, patients, visits and reports) is stored in
PostgreSQL through the backend's `/api/v1` data API. Each signed-in user, identified by a login
proxy in front of the backend, only ever sees their own data. For demos and local development the
web app can instead be built to keep everything in the browser's `localStorage`
(`DATA_STORAGE=local`).

The frontend is shared between the web and desktop builds. Storage, audio capture and the backend
calls sit behind interfaces, so each platform and each storage mode plugs in its own
implementation without touching the pages.

How a visit flows through the system, the data model, identity and data isolation, and the report
quality checks are described in **[docs/architecture.md](docs/architecture.md)**.

## MedWhisper, a separate open-source model

MedWhisper is not part of ScribeAId and is not in this repository. It is an Italian speech
recognition model fine-tuned for clinical language, which we trained and publish separately as
**[ReportAId/medwhisper-large-v3-ita](https://huggingface.co/ReportAId/medwhisper-large-v3-ita)**.
Any software that runs Whisper models can use it. ScribeAId can use it through the optional
[`asr/`](asr/) server, instead of a hosted speech-to-text API:

|                   |                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Base model        | `openai/whisper-large-v3-turbo` (0.8B parameters)                                                                                      |
| Word Error Rate   | **4.5%** on a held-out clinical test set, against 7.9% for the base model — a ~43% relative reduction                                  |
| Throughput        | 40–70% of input duration on a 4-core CPU; live chunks need a GPU, see [requirements](docs/requirements.md)                             |
| Licence           | AGPL-3.0, the same as this repository                                                                                                  |
| CTranslate2 build | [`ReportAId/medwhisper-large-v3-ita-ct2`](https://huggingface.co/ReportAId/medwhisper-large-v3-ita-ct2), ~2× faster via faster-whisper |

Running it yourself keeps consultation audio — the most sensitive asset in the system — inside
your own infrastructure. See [Running transcription locally](#running-transcription-locally).

## Repository layout

| Path           | What it is                                                 |
| -------------- | ---------------------------------------------------------- |
| `app/web`      | The frontend — runs in a browser or inside Electron        |
| `app/desktop`  | Electron shell hosting the web app with Node API access    |
| `app/shared/*` | Types and service classes shared across platforms          |
| `backend`      | FastAPI service: transcription and report generation       |
| `asr`          | Optional speech-to-text server (MedWhisper by default), not needed to run ScribeAId |
| `docs`         | Architecture, deployment, Docker and privacy documentation |

## Requirements

CPU, RAM, GPU, disk and supported platforms for running ScribeAId are in
**[docs/requirements.md](docs/requirements.md)**. To develop it you need:

- [Node.js 24](https://nodejs.org/en/download/)
- [pnpm 10](https://pnpm.io/installation) — workspace management
- [uv](https://docs.astral.sh/uv/) — Python dependency management
- [Docker](https://www.docker.com/get-started) — production builds
- An API key for an OpenAI-compatible provider. Report generation always needs one; transcription
  can instead run on your own hardware — see [MedWhisper](#medwhisper-a-separate-open-source-model)

## Quickstart

```bash
git clone https://github.com/ReportAId/scribeaid-oss.git
cd scribeaid-oss
cp .env.example .env     # then add your OPENAI_API_KEY
make dev
```

`make dev` installs what is missing, then starts the backend on port 8099 and the web app on port
3001. Open http://localhost:3001. The backend reads its settings from `.env`.

Run the two halves separately if you prefer:

```bash
make dev-backend    # uv run uvicorn on :8099 (installs Python deps, loads .env)
make dev-web        # pnpm install, build shared packages, vite on :3001
make dev-desktop    # same install and build, then the Electron shell
```

Other ports: `make dev BACKEND_PORT=8199 WEB_PORT=3101`.

## Testing

```bash
make test           # backend pytest + web Playwright suites
make lint           # eslint + typecheck across the workspace
```

The test fixtures are synthetic: audio samples are recorded scripted phrases and patient
fiscal codes start with `XXXXXX` (e.g. `XXXXXX85M01H501Y`), so they cannot belong to anyone.
**Never commit real recordings, reports, or patient databases** — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Configuration

All settings are environment variables; see [.env.example](.env.example) for the full list.

| Variable                                          | Default                         | Purpose                                                                       |
| ------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------- |
| `OPENAI_API_KEY`                                  | unset                           | LLM provider key (not needed to start the service)                            |
| `OPENAI_BASE_URL`                                 | OpenAI                          | Another OpenAI-compatible endpoint, see [Data sovereignty](#data-sovereignty) |
| `OPENAI_REPORT_MODEL`                             | `gpt-5`                         | Report generation                                                             |
| `OPENAI_REASONING_EFFORT`                         | `low`                           | Reasoning effort for the report model                                         |
| `OPENAI_VISIT_CHECK_MODEL`                        | `gpt-4.1-mini`                  | Checks that a recording is a visit before writing a report                    |
| `OPENAI_MODEL`                                    | `gpt-4.1`                       | Patient summary and other helpers                                             |
| `OPENAI_TRANSCRIPTION_MODEL`                      | `gpt-transcribe`                | Speech-to-text                                                                |
| `REPORT_HEADER`                                   | empty                           | Report header for everyone (`\n` for new lines); empty: each doctor sets it   |
| `REPORT_LOGO_URL`                                 | empty                           | Report logo for everyone (`https://` or `data:image/` URL)                    |
| `TRANSCRIPTION_BASE_URL`, `TRANSCRIPTION_API_KEY` | unset                           | Self-hosted speech-to-text, see below                                         |
| `STORAGE_MODE`                                    | `local`                         | `postgres` to store clinical data in PostgreSQL                               |
| `DATABASE_URL`                                    | unset                           | `postgresql+psycopg://…`, with `STORAGE_MODE=postgres`                        |
| `AUTH_MODE`, `AUTH_ISSUER`, `AUTH_*_HEADER`       | `disabled`                      | Sign-in through a login proxy, see [deployment](docs/deployment.md)           |
| `CORS_ALLOW_ORIGINS`                              | unset                           | Only for a web app served from another origin                                 |
| `API_PREFIX`                                      | empty                           | Leave empty                                                                   |
| `DATA_STORAGE` (web build)                        | `server` (image), `local` (dev) | Where the web app keeps data: PostgreSQL via the backend, or the browser      |
| `API_URL`, `WEBSOCKET_URL` (web build)            | same origin                     | Only for a backend on another origin                                          |
| `DEV_BACKEND_URL`                                 | `http://localhost:8099`         | Backend used by the Vite development proxy                                    |

### Data sovereignty

Consultation audio and clinical narrative are health data, so where each AI step runs is your
choice. The default configuration uses the OpenAI API; every step can be pointed elsewhere without
code changes.

**Speech-to-text** — the audio. Run it on your own hardware with the [`asr/`](asr/) service and
MedWhisper, so recordings never leave your infrastructure, or point `TRANSCRIPTION_BASE_URL` at
any OpenAI-compatible endpoint, for example one in the EU.

**Report generation** — the transcript text. It is designed for large cloud models, which give the
most faithful reports. Point `OPENAI_BASE_URL` at the provider you choose, for example:

- **Azure OpenAI Service** in an EU region, through the SDK's `AzureOpenAI` client or a gateway
  that presents an OpenAI-compatible surface;
- **Claude on Amazon Bedrock or Google Vertex AI** in an EU region, behind a translating gateway.

The provider is a processor under GDPR: you need a data processing agreement, a lawful basis for any
transfer outside the EEA, and written confirmation that your data is not used for training.
ScribeAId asks the provider not to store generated reports.

**Report generation on your own hardware** is possible, with two things to plan:

- **Evaluate the model first.** Smaller open-weights models are more likely to add things that were
  not said. Run the faithfulness eval in [`backend/evals`](backend/evals) (see
  [architecture](docs/architecture.md#report-quality)) against the model you want to use before
  putting it in front of clinicians.
- **API compatibility.** Report generation uses the Responses API with structured outputs. OpenAI
  and Azure OpenAI implement it; vLLM, llama.cpp and Ollama currently do not, so a local model
  needs a gateway that implements Responses, or a small backend change to use chat completions
  with a JSON schema.

### Running transcription locally

The [`asr/`](asr/) service in this repository hosts MedWhisper behind an OpenAI-compatible
`POST /v1/audio/transcriptions` endpoint. The backend reaches speech-to-text through the OpenAI
SDK, so redirecting it needs one environment variable and no code changes:

```bash
make dev-local
```

That runs the ASR service, the backend pointed at it, and the web app together. The first start
downloads the model (~3 GB) and loads it into memory before serving.

To wire it up by hand, or to use a different OpenAI-compatible server:

```bash
TRANSCRIPTION_BASE_URL=http://localhost:8000/v1
OPENAI_TRANSCRIPTION_MODEL=ReportAId/medwhisper-large-v3-ita-ct2
```

With Docker, the service is behind an opt-in profile so the default stack stays light:

```bash
make build-asr   # or pull a released ghcr.io/reportaid/scribeaid-asr image
TRANSCRIPTION_BASE_URL=http://scribeaid-asr:8000/v1 docker compose --profile local-asr up -d
```

What this does and does not change:

- **Both** transcription paths are covered — the `POST /audio/transcribe` upload and the
  `/ws/transcribe` streaming socket. Audio never reaches OpenAI.
- **Report generation is unaffected.** It is configured separately, via `OPENAI_BASE_URL` and
  `OPENAI_REPORT_MODEL`. That is deliberate: the recording stays local while the text step can use
  a stronger model. Set both variables to move each half independently.
- Per-minute cost accounting reports `0.0` for local transcription instead of inventing an
  OpenAI price.

Leave `TRANSCRIPTION_BASE_URL` unset and speech-to-text follows whatever `OPENAI_BASE_URL` points
at; leave both unset and everything goes to OpenAI.

## Deployment

**For real users on one server**, [docs/production.md](docs/production.md) runs the published
images with HTTPS, login through your identity provider and PostgreSQL: copy
`.env.production.example` to `.env`, fill it in, and start `docker-compose.prod.yml`.

**On other platforms** you need the two published images (`ghcr.io/reportaid/scribeaid-web` and
`-backend`), a PostgreSQL database, a login proxy (for example oauth2-proxy) in front of the
backend, and an LLM provider. **[docs/deployment.md](docs/deployment.md)** walks through the
database and migrations, login and identity headers, routing, every configuration variable, the
checks after a deploy, and rollback.

**To try it locally**, the default Compose stack builds the web and backend images, keeps data in
the browser and has no login. It exposes everything on one origin through a small Nginx gateway:

```bash
docker compose up --build -d
open http://localhost:3000
```

No hosted URL is baked into these images. The gateway routes `/api` and `/ws` to the backend and
all other paths to the web container. Run the repeatable smoke test with `make smoke-compose`; it
uses isolated ports, verifies the web and health endpoint, checks the browser's WebSocket URL, and
then removes the test stack.

See [docs/docker.md](docs/docker.md) for the local stack.

## Contributing

Bug reports and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) for the
development workflow and the rules on handling clinical data. Security issues go to
[SECURITY.md](SECURITY.md) — please do not open a public issue for those.

## Support and consulting

For commercial support, deployment help, or consulting on running ScribeAId in a clinical setting:
**scribeaid@reportaid.ai**

Questions about using the project are better off as a GitHub issue or discussion, where the
answers stay searchable for everyone else.

## License

Copyright (C) 2026 ReportAId. Licensed under the GNU Affero General Public License v3.0 —
see [LICENSE](LICENSE).

AGPL extends copyleft to network use: if you run a modified ScribeAId as a service that other
people interact with, you have to offer those users the source of your modified version. Running
it unmodified, or modifying it for use inside your own organisation without offering it as a
service to others, does not trigger that.

If AGPL does not work for your situation — a common one is an EHR vendor integrating ScribeAId
into a proprietary product — a commercial licence is available: **scribeaid@reportaid.ai**.
