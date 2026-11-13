# Requirements

The hardware, platforms and network access ScribeAId needs. Each number says where it comes from:

- **Measured (prod)**: our production on Kubernetes (x86), idle with occasional real users.
- **Measured (M4)**: Docker on an Apple M4 Pro (linux/arm64 containers, 14 CPUs given to Docker).
  x86 servers, especially for speech-to-text, can be faster or slower: re-measure on your hardware.
- **Estimate** or **Published**: not measured by us; the source is given.

## ScribeAId

The application itself. Speech-to-text and reports go to OpenAI-compatible APIs, so nothing
heavy runs locally.

| Component      | CPU                         | RAM                         | Source                                                   |
| -------------- | --------------------------- | --------------------------- | -------------------------------------------------------- |
| Backend        | ~2 mCPU idle                | ~120 MiB idle               | Measured (prod)                                          |
| Backend, load  | ~1.5% of a core per visit   | +~60 MiB per running ffmpeg | Measured (M4), see [Concurrency](#concurrency)           |
| Web (`serve`)  | negligible                  | 40–46 MiB                   | Measured (prod 46 MiB, M4 39 MiB)                        |
| PostgreSQL     | negligible                  | 65–150 MiB                  | Measured (M4): 66 MiB empty, 145 MiB after 10,000 visits |
| oauth2-proxy   | negligible                  | ~7 MiB                      | Measured (prod)                                          |
| **Total host** | **2 vCPU**                  | **2 GB (4 GB comfortable)** | Estimate, from the rows above plus OS and reverse proxy  |

Our production Kubernetes settings, for reference: backend 500m / 1Gi requested, 1500m / 3Gi
limit; web 100m / 256Mi; oauth2-proxy 15m / 100Mi. Report generation takes 12–19 s with `gpt-5`
(measured, prod), almost all of it waiting for the LLM, not local CPU.

## Optional: self-hosted speech-to-text

Not needed to run ScribeAId. This section applies only if you run the optional [`asr/`](../asr/)
server instead of a hosted speech-to-text API, and adds to the requirements above. The numbers are
for [MedWhisper](../README.md#medwhisper-a-separate-open-source-model)
(`ReportAId/medwhisper-large-v3-ita-ct2`), a separate open-source model and the server's default.

### On CPU

| Measured (M4), `asr/` image on CPU          | `NUMBER_OF_MODELS=1` | `NUMBER_OF_MODELS=2` (default) |
| ------------------------------------------- | -------------------- | ------------------------------ |
| RAM after loading                           | 3.1 GiB              | 6.1 GiB                        |
| RAM peak while transcribing                 | 4.6 GiB              | 6.7 GiB                        |
| CPU while transcribing                      | 4 cores              | up to 8 cores                  |
| Load time, model already cached             | 2.5 s                | 3 s                            |
| Model on disk (`HF_HOME`), shared by models | 3.1 GB               | 3.1 GB                         |

Each model uses 4 threads (the CTranslate2 default), so plan 4 cores and ~4.5 GB RAM per model.
The weights are stored in float32 and loaded as such on CPU.

Speed, as transcription time divided by audio duration (lower is faster), one model, measured (M4):

| Audio                                  | Time / duration |
| -------------------------------------- | --------------- |
| 58 s of Italian speech                 | 0.39–0.40       |
| 5 min of Italian speech                | 0.50            |
| 3.3 s sample                           | 3.0             |
| 5 s chunk (what the live view sends)   | 1.5–1.9         |

Whisper processes audio in 30-second windows, so a 5-second chunk costs almost as much as 30
seconds of audio. Long recordings run at 0.4–0.5× their duration, in line with the 0.5–0.7× on a
4-core CPU on the [model card](https://huggingface.co/ReportAId/medwhisper-large-v3-ita). The live
view, however, sends a 5-second chunk every 5 seconds per visit, and on our test machine each one
took 7.6–9.8 s: **one CPU model could not keep up with even one live visit**. A second model
adds capacity only if there are spare cores (two parallel chunks took 12.9 s each with 2 models).
Use CPU for low volumes where the transcript may lag behind the visit, and re-measure on your
server (x86 with AVX-512 can be considerably faster); for live use at any scale, use a GPU.

### On GPU

**Not measured by us.** Guidance from published numbers:

| Item                       | Value                                                                                       | Source                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| VRAM, large-v3-turbo, fp16 | 2.0–2.7 GB per model                                                                        | Published, [RunPod](https://www.runpod.io/articles/guides/best-gpu-for-whisper)                                                                |
| VRAM, large-v2, fp16       | 4.5 GB (13 min of audio in 63 s, beam 5, RTX 3070 Ti)                                        | Published, [faster-whisper benchmarks](https://github.com/SYSTRAN/faster-whisper#benchmark)                                                     |
| VRAM per model, `asr/`     | plan ~4–5 GB: `asr/` does not set a compute type, so CTranslate2 keeps the float32 weights | Estimate                                                                                                                                       |
| GPU                        | NVIDIA with CUDA 12 and cuDNN 9; 8 GB holds the default 2 models, 16 GB leaves headroom      | Estimate; library requirements from [faster-whisper](https://github.com/SYSTRAN/faster-whisper#gpu)                                             |
| Host                       | 4 vCPU, 8 GB RAM, plus the ScribeAId requirements above                                                          | Estimate                                                                                                                                       |

The `asr/` image is CPU-only as built (`python:3.11-slim`, without the CUDA and cuDNN libraries).
For a GPU, build it on an NVIDIA CUDA 12 + cuDNN 9 base image and run it with the NVIDIA container
runtime; faster-whisper then uses the GPU automatically. Apple Silicon GPUs are not used inside
Docker; natively on macOS the optional `lightning_whisper` backend uses MLX (see
[`asr/README.md`](../asr/README.md)).

## Concurrency

**Backend.** The only CPU-heavy local step is ffmpeg converting each audio chunk to 16 kHz WAV.
Measured (M4), 5-second Opus chunk:

| ffmpeg runs in parallel | CPU per chunk | Throughput      |
| ----------------------- | ------------- | --------------- |
| 1                       | 65 ms         | 18 chunks/s     |
| 4                       | 66 ms         | 70 chunks/s     |
| 8                       | 70 ms         | 117 chunks/s    |

A live visit sends one chunk every 5 s, about 1.5% of a core: **one core handles about 50 live
visits** with headroom (estimate from the above; Python and WebSocket overhead not separately
measured). Each running ffmpeg peaks at ~58 MiB. Four in parallel kept the whole backend container
at 100–115 MiB.

The whole-visit backup (used when live transcription lost pieces) is converted and split into
10-minute parts: a 60-minute recording (14 MB of Opus) took 4 s and 10 CPU-seconds, and writes
~115 MB of temporary WAV to `/tmp` until the transcription returns (measured, M4). The upload is
also held in memory.

**Speech-to-text.** The cloud provider sets the limit. With `asr/`, each model transcribes one
request at a time and the others wait in a queue; size `NUMBER_OF_MODELS` against cores (CPU) or
VRAM (GPU), as in the tables above.

## Disk

| Item                         | Size                                                         | Source                                    |
| ---------------------------- | ------------------------------------------------------------ | ----------------------------------------- |
| Backend image                | 250 MB compressed (amd64), 1.0 GB unpacked (arm64)           | Measured                                  |
| Web image                    | 90 MB compressed (amd64), 0.4 GB unpacked (arm64)            | Measured                                  |
| ASR image (optional)         | 0.8 GB unpacked (arm64)                                      | Measured                                  |
| MedWhisper cache (optional)  | 3.1 GB on disk, ~1.8 GB downloaded on first start            | Measured (M4)                             |
| PostgreSQL per visit         | 7–25 KB (transcript + report)                                | Measured and estimate, see below          |

The database stores text only. A visit holds its transcript (~14 KB for 15 minutes of speech) and
its report (~3 KB, stored twice: as text and as sections). 10,000 synthetic visits took 79 MB
(measured, M4), but the synthetic text compresses better than real speech; plan for up to ~25 KB
per visit uncompressed (estimate), so a doctor seeing 5,000 visits a year adds ~125 MB.

**Audio is not stored on the server.** Live chunks and backup uploads are written to temporary
files and deleted once transcribed; the backup of the visit in progress lives in the browser's
IndexedDB (see [architecture](architecture.md)). Mount a volume on the ASR `HF_HOME` so the model
is not downloaded again on every start.

## Network

- **Outbound HTTPS to the LLM provider**, always: reports need an OpenAI-compatible API
  (`OPENAI_BASE_URL`). A self-hosted model is possible only through a server or gateway that
  implements the Responses API with structured outputs (not tested by us; see
  [Data sovereignty](../README.md#data-sovereignty)).
- **Outbound HTTPS to the speech-to-text provider** unless you run `asr/`. The backend sends each
  5-second chunk as 16 kHz mono WAV, 160 KB, so ~0.26 Mbit/s per live visit.
- **huggingface.co** on the first ASR start, or set `WHISPER_MODEL` to a local path.
- Browser to server: a few tens of KB of compressed audio every 5 s per live visit (the 3.3 s test
  sample is 27 KB as WebM).

## Platforms

**Server.** Release images are built for `linux/amd64` and `linux/arm64`. Images built from `main`
(`latest`, `sha-*`) are currently `linux/amd64` only, and the ASR image is not published: build it
from [`asr/`](../asr/) (its published image, where available, may be `linux/amd64` only). All three
images build and run on `linux/arm64` from source: the measurements above were taken that way.
PostgreSQL 15+ and oauth2-proxy publish multi-architecture images. Check what a tag supports with:

```bash
docker buildx imagetools inspect ghcr.io/reportaid/scribeaid-backend:<tag>
```

**Browser.** Current Chrome, Edge, Firefox or Safari (14.1 or later; before 18.4
Safari records MP4 instead of WebM, which the backend also accepts) on desktop, tablet or phone. A microphone is required, and browsers only
allow it on HTTPS pages (or `localhost`).
