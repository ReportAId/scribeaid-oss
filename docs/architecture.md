# Architecture

How ScribeAId is put together, how a visit flows through it, and where data lives. For running it
in production see [deployment.md](deployment.md).

## Components

```mermaid
graph LR
  Browser[Web app<br/>React, in the browser]
  Proxy[Login proxy<br/>e.g. oauth2-proxy]
  Backend[Backend<br/>FastAPI]
  DB[(PostgreSQL)]
  LLM[LLM provider<br/>OpenAI-compatible]
  ASR[asr/ MedWhisper<br/>optional, self-hosted]

  Browser -->|HTTPS + WebSocket| Proxy
  Proxy -->|/api, /ws + identity headers| Backend
  Proxy -->|everything else| Web[Web container<br/>static files]
  Backend --> DB
  Backend -->|reports, guardrail| LLM
  Backend -->|transcription| LLM
  Backend -.->|transcription, self-hosted| ASR
```

| Component    | Path           | Role                                                                                  |
| ------------ | -------------- | ------------------------------------------------------------------------------------- |
| Web app      | `app/web`      | React UI: visits, recording, report review and editing, settings                      |
| Shared logic | `app/shared/*` | Types, services and browser implementations used by the web app                       |
| Desktop      | `app/desktop`  | Experimental Electron shell that loads the web app                                    |
| Backend      | `backend`      | Transcription (streaming and upload), report generation, guardrail, clinical data API |
| ASR          | `asr`          | Optional OpenAI-compatible speech-to-text server for the MedWhisper model             |
| Database     | —              | PostgreSQL, used when the backend runs with `STORAGE_MODE=postgres`                   |

The browser only ever talks to one origin. The reverse proxy (or the Compose gateway) sends `/api`
and `/ws` to the backend and everything else to the web container.

## Frontend layering

Pages and components do not call the backend or storage directly. They call the `Api` object
(`app/web/src/api`), which delegates to **services** (`app/shared/services`). Services hold the
business rules and depend on interfaces, not implementations:

- **Repositories** store and load data: `IDoctorRepository`, `IConfigRepository`,
  `ITemplateRepository`, `IPatientRepository`, `IVisitRepository`, `IReportRepository`.
- **Providers** talk to external systems: microphone (`AudioProvider`), live transcription
  (`TranscriptionProvider`, WebSocket), report generation (`ReportProvider`).
- **Processors** handle one-off processing, such as the PDF and the patient summary.

The browser implementations live in `app/shared/browser/src/<entity>/`. Every entity has two
repositories with the same interface:

- `repository.ts` — browser `localStorage`;
- `server-repository.ts` — the backend's `/api/v1`.

`storage.ts` picks one set for the whole app, from `DATA_STORAGE` at build time, so data is never
split between the two. To add a storage backend, implement the six repository interfaces and add a
branch there; pages and services do not change.

## Data storage

| `DATA_STORAGE` (web build) | Where clinical data lives     | Needs                                                     | Use for                  |
| -------------------------- | ----------------------------- | --------------------------------------------------------- | ------------------------ |
| `server` (Docker default)  | PostgreSQL, through `/api/v1` | Backend with `STORAGE_MODE=postgres` behind a login proxy | Production               |
| `local` (dev default)      | The browser's `localStorage`  | Nothing                                                   | Demos, local development |

In server mode the backend owns these tables (`backend/clinical.py`, Alembic migrations in
`backend/migrations`):

| Table                          | Holds                                                               |
| ------------------------------ | ------------------------------------------------------------------- |
| `accounts`                     | The owner of everything below                                       |
| `users`, `external_identities` | The signed-in person and their identity provider subject            |
| `doctor_profiles`              | Name, surname, specialty of each user                               |
| `app_configs`                  | Per-doctor settings (greeting, patient identifier, consent) as JSON |
| `templates`                    | Custom report templates (built-in templates ship with the web app)  |
| `patients`                     | Patients, identified by email and/or fiscal code                    |
| `visits`                       | One patient, a template, notes, transcription                       |
| `reports`                      | At most one per visit; sections as JSON                             |

Every clinical row has an `account_id`. Deleting an account (`DELETE /api/v1/account`, the
"Elimina tutti i dati" button in Settings) removes everything it owns through `ON DELETE CASCADE`.

The audio backup of the visit in progress always stays in the browser (IndexedDB): it exists only
to recover the current recording and is cleared once the report is created.

## Identity and data isolation

The backend does not handle passwords or sessions. In production it runs with
`AUTH_MODE=trusted_proxy`: a login proxy in front of it authenticates the user and forwards
identity headers (`X-Auth-Request-User` or `-Subject`, `-Email`; names are configurable). The
backend trusts those headers, so **it must only be reachable through that proxy**.

On each request the backend resolves `(issuer, subject)` to a user and account, creating them on
the first sign-in. Every `/api/v1` route opens one transaction bound to that account
(`backend/api_session.py`): lists are filtered by `account_id`, and a row of another account
answers 404, exactly like a missing one. Tests in `backend/tests/test_api_*.py` check this for
every resource with two independent owners.

## A visit, end to end

1. **Start.** The doctor opens a visit; the patient is found by fiscal code or email, or created.
2. **Record.** The browser records two streams from the same microphone:
   - 5-second chunks sent over the `/ws/transcribe` WebSocket. The backend transcribes each one
     (off its event loop) and sends the text back, so the transcript grows during the visit. The
     socket reconnects by itself and queues audio while offline.
   - one continuous low-bitrate recording kept in IndexedDB as a backup.
3. **Stop.** The last chunk is flushed before the session closes. If live transcription had a
   problem (dropped connection, failed chunk, empty text), the backup is sent to
   `POST /api/audio/transcribe-recording`. The backend splits it into 10-minute parts and
   transcribes them in parallel. Otherwise the backup is not used.
4. **Report.** `POST /api/report/generate` first runs a **guardrail** (`backend/visit_guard.py`)
   that classifies the transcript as a visit, a dictation or something else. It then generates
   the report sections from the template with a prompt built for faithfulness: nothing that was
   not said, unclear words marked `[?]`, the doctor's voice. The doctor sees the steps and an
   estimate while waiting.
5. **Review.** The doctor edits the sections; edits are saved automatically. Printing or copying
   a report that still contains `[?]` asks for confirmation.

## Report quality

The report prompt is in `backend/main.py` (`generate_report`). `backend/evals/` holds a
faithfulness eval: synthetic transcripts with traps (allergies never discussed, an uncertain drug,
a dose never said, a garbled word…). It checks that numbers, drug names and risky phrases in the
report all come from the transcript. It calls the LLM, so it runs by hand:

```bash
OPENAI_API_KEY=... uv run --project backend python -m backend.evals.report_faithfulness --runs 3
```

Run it before and after any change to the prompt, the default template or the report model.

## Backend layout

| Module                                  | What it does                                                        |
| --------------------------------------- | ------------------------------------------------------------------- |
| `main.py`                               | App setup, transcription endpoints and WebSocket, report generation |
| `visit_guard.py`                        | Visit / dictation / not-a-visit classifier                          |
| `api.py`, `api_*.py`                    | `/api/v1`: one module per resource, plus shared session plumbing    |
| `api_contracts.py`, `api_pagination.py` | Error envelope and cursor pagination for `/api/v1`                  |
| `auth.py`, `identity.py`                | Trusted-proxy identity, account provisioning                        |
| `persistence.py`, `clinical.py`         | Database settings and session, clinical models                      |
| `readiness.py`                          | `/api/ready` checks (database)                                      |
| `migrations/`                           | Alembic migrations                                                  |
