FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    TZ=Europe/Rome \
    OPENAI_API_KEY="" \
    API_PREFIX=""

WORKDIR /app

# ffmpeg transcodes the browser's WebM chunks to WAV before transcription
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN python -m pip install --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY . ./

# run as non-root (uid 1000) with a writable HOME
RUN useradd --uid 1000 --create-home --home-dir /home/app app && chown -R 1000:1000 /app
ENV HOME=/home/app
USER 1000

EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]


