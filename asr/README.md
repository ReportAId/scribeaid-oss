# ScribeAId ASR

A small OpenAI-compatible speech-to-text server, so consultation audio can be transcribed on your
own hardware instead of a hosted API. It is optional: ScribeAId works with any OpenAI-compatible
speech-to-text API.

It serves `POST /v1/audio/transcriptions` with the same request and response shape as OpenAI's
endpoint. The ScribeAId backend reaches transcription through the OpenAI SDK, so pointing
`TRANSCRIPTION_BASE_URL` at this service is all the wiring required — no application changes.

Default model: [`ReportAId/medwhisper-large-v3-ita-ct2`](https://huggingface.co/ReportAId/medwhisper-large-v3-ita-ct2),
our Italian clinical ASR model (4.5% WER on a held-out clinical set). MedWhisper is a separate
project published on Hugging Face; this server can serve any CTranslate2 Whisper model instead
(`WHISPER_MODEL`). The weights and this service are both distributed under AGPL-3.0.

## Running it

```bash
cd asr
uv sync
uv run uvicorn main:app --host 0.0.0.0 --port 8000
```

The first start downloads the model from Hugging Face (~3 GB on disk for the CT2 build) and loads
`NUMBER_OF_MODELS` copies into memory before serving (~3 GB of RAM each on CPU; see
[requirements](../docs/requirements.md)).

Then point the backend at it:

```bash
TRANSCRIPTION_BASE_URL=http://localhost:8000/v1
```

From the repository root, `make dev-asr` runs the service and `make dev-local` runs the whole
stack with local transcription.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `WHISPER_MODEL` | `ReportAId/medwhisper-large-v3-ita-ct2` | Any CTranslate2 Whisper build, or a local path |
| `WHISPER_BACKEND` | auto | `faster_whisper` or `lightning_whisper`; auto-selected from the detected device |
| `WHISPER_LANGUAGE` | `it` | Used when the request does not specify one |
| `WHISPER_BEAM_SIZE` | `5` | Higher is slower and slightly more accurate |
| `NUMBER_OF_MODELS` | `2` | Models held in memory. Each one is a full copy of the weights |
| `LOG_LEVEL` | `INFO` | |

## Choosing a backend

`faster_whisper` (CTranslate2) runs everywhere — CPU, CUDA, and Apple Silicon — and is the
default. `lightning_whisper` uses MLX and is Apple-Silicon only; install it with
`uv sync --extra mlx`. Model instances are not concurrency-safe, so requests take one from a pool
and return it afterwards rather than sharing.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/audio/transcriptions` | OpenAI-compatible transcription (`file`, `language`, `prompt`, `response_format`) |
| `POST /audio/transcriptions` | Same handler, for clients that omit the `/v1` prefix |
| `GET /health` | Model, device, and pool state |

The `model` form field is accepted and ignored — the served model is fixed by `WHISPER_MODEL`,
since loading weights per request would be far too slow.

## Notes

Uploaded audio is staged in a temporary file because faster-whisper reads from a path, and is
deleted as soon as the transcription returns. Nothing is retained on disk.
