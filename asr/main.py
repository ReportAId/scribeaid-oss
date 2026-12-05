"""OpenAI-compatible speech-to-text server for self-hosted Whisper models.

Exposes POST /v1/audio/transcriptions with the same request and response shape as
the OpenAI endpoint, so the ScribeAId backend can be pointed at it by setting
TRANSCRIPTION_BASE_URL — no application changes required.

Defaults to ReportAId/medwhisper-large-v3-ita-ct2, our Italian clinical model.
"""

import asyncio
import logging
import os
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse

from transcription import (
    DEFAULT_FASTER_WHISPER_MODEL,
    ModelConfiguration,
    TranscriptionConfig,
    TranscriptionError,
    TranscriptionModelFactory,
    detect_device,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

WHISPER_MODEL = os.getenv("WHISPER_MODEL", DEFAULT_FASTER_WHISPER_MODEL)
MODEL_TYPE = os.getenv("WHISPER_BACKEND")  # faster_whisper | lightning_whisper
# Each worker holds a loaded copy of the model, so this trades memory for
# concurrency. The streaming path sends a chunk every few seconds per session.
POOL_SIZE = int(os.getenv("NUMBER_OF_MODELS", "2"))
DEFAULT_LANGUAGE = os.getenv("WHISPER_LANGUAGE", "it")
BEAM_SIZE = int(os.getenv("WHISPER_BEAM_SIZE", "5"))


class ModelPool:
    """A fixed set of loaded models handed out one request at a time.

    faster-whisper model instances are not safe to use concurrently, so each is
    guarded by the queue rather than shared.
    """

    def __init__(self, size: int):
        self._queue: asyncio.Queue = asyncio.Queue()
        self._size = size
        self.loaded = 0

    def load(self) -> None:
        config = ModelConfiguration(faster_whisper_model=WHISPER_MODEL)
        factory = TranscriptionModelFactory(config)
        for _ in range(self._size):
            model = factory.create_model(MODEL_TYPE)
            # Touch the lazy property so the weights are resident before the
            # first request rather than during it.
            _ = model.model
            self._queue.put_nowait(model)
            self.loaded += 1
        logger.info(
            "Loaded %d× %s on %s", self.loaded, WHISPER_MODEL, detect_device().value
        )

    @asynccontextmanager
    async def acquire(self):
        model = await self._queue.get()
        try:
            yield model
        finally:
            self._queue.put_nowait(model)


pool = ModelPool(POOL_SIZE)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(pool.load)
    yield


app = FastAPI(title="ScribeAId ASR", lifespan=lifespan)


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model": WHISPER_MODEL,
        "device": detect_device().value,
        "models_loaded": pool.loaded,
    }


@app.post("/v1/audio/transcriptions")
@app.post("/audio/transcriptions")
async def transcriptions(
    file: UploadFile = File(...),
    model: Optional[str] = Form(None),
    language: Optional[str] = Form(None),
    prompt: Optional[str] = Form(None),
    response_format: str = Form("json"),
    temperature: Optional[float] = Form(None),
):
    """OpenAI-compatible transcription.

    `model` is accepted and ignored: the served model is chosen by the
    WHISPER_MODEL environment variable, because loading weights per request
    would be far too slow.
    """
    if model and model != WHISPER_MODEL:
        logger.info("Ignoring requested model %r; serving %s", model, WHISPER_MODEL)

    audio = await file.read()
    if not audio:
        raise HTTPException(status_code=400, detail="Empty audio file")

    suffix = Path(file.filename or "audio.wav").suffix or ".wav"
    config = TranscriptionConfig(
        language=language or DEFAULT_LANGUAGE,
        initial_prompt=prompt,
        beam_size=BEAM_SIZE,
        temperature=temperature,
    )

    # faster-whisper reads from a path, so the upload is staged on disk and
    # removed immediately afterwards — consultation audio is not left lying around.
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio)
            tmp_path = tmp.name

        async with pool.acquire() as whisper:
            result = await asyncio.to_thread(whisper.transcribe, tmp_path, config)
    except TranscriptionError as exc:
        logger.exception("Transcription failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if tmp_path:
            Path(tmp_path).unlink(missing_ok=True)

    text = (result.text or "").strip()

    if response_format == "text":
        return PlainTextResponse(text)
    return {"text": text, **result.metadata}
