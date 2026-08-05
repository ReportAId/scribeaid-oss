# ReportAId Backend (FastAPI)

FastAPI service providing API endpoints equivalent to the Electron app's `openai-service.js`.

## Setup

1. Install deps with uv:

```bash
uv sync
```

2. Set environment variables (shell):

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

## Endpoints (selection)

- POST `/config/update`
- GET `/connection/test`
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


