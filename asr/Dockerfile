FROM python:3.15-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    TZ=Europe/Rome \
    WHISPER_MODEL="ReportAId/medwhisper-large-v3-ita-ct2" \
    NUMBER_OF_MODELS=2 \
    HF_HOME=/home/app/.cache/huggingface

WORKDIR /app

COPY pyproject.toml README.md ./
COPY transcription ./transcription
RUN python -m pip install --upgrade pip \
    && pip install --no-cache-dir .

COPY . ./

# run as non-root (uid 1000) with a writable HOME for the model cache
RUN useradd --uid 1000 --create-home --home-dir /home/app app && chown -R 1000:1000 /app /home/app
ENV HOME=/home/app
USER 1000

EXPOSE 8000

# Weights are downloaded on first start; mount a volume on HF_HOME to keep them
# across restarts rather than re-fetching ~1.5 GB every time.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
