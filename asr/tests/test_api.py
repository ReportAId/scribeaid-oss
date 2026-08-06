"""Contract tests for the OpenAI-compatible transcription endpoint.

The model itself is stubbed: these assert the request and response shape the
ScribeAId backend relies on, without downloading weights in CI.
"""

from contextlib import asynccontextmanager

import pytest
from fastapi.testclient import TestClient

import main
from transcription import TranscriptionResult


class StubModel:
    def __init__(self):
        self.calls = []

    def transcribe(self, audio_path, config):
        self.calls.append((audio_path, config))
        return TranscriptionResult(
            text="  Buongiorno dottore  ",
            metadata={"language": "it", "duration": 3.2},
        )


class StubPool:
    def __init__(self):
        self.model = StubModel()
        self.loaded = 1

    def load(self):
        pass

    @asynccontextmanager
    async def acquire(self):
        yield self.model


@pytest.fixture
def client(monkeypatch):
    pool = StubPool()
    monkeypatch.setattr(main, "pool", pool)
    with TestClient(main.app) as c:
        c.stub_pool = pool
        yield c


def _audio():
    return {"file": ("visit.wav", b"RIFF....fake wav bytes", "audio/wav")}


def test_health_reports_model_and_device(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["model"] == main.WHISPER_MODEL
    assert body["device"] in {"cuda", "mps", "cpu"}


def test_returns_openai_shaped_json(client):
    response = client.post("/v1/audio/transcriptions", files=_audio())
    assert response.status_code == 200
    body = response.json()
    # The OpenAI SDK reads result.text, so this key is the contract.
    assert body["text"] == "Buongiorno dottore"
    assert body["language"] == "it"


def test_supports_text_response_format(client):
    response = client.post(
        "/v1/audio/transcriptions",
        files=_audio(),
        data={"response_format": "text"},
    )
    assert response.status_code == 200
    assert response.text == "Buongiorno dottore"


def test_path_without_v1_prefix_also_works(client):
    response = client.post("/audio/transcriptions", files=_audio())
    assert response.status_code == 200


def test_language_and_prompt_reach_the_model(client):
    client.post(
        "/v1/audio/transcriptions",
        files=_audio(),
        data={"language": "en", "prompt": "clinical terms"},
    )
    _, config = client.stub_pool.model.calls[-1]
    assert config.language == "en"
    assert config.initial_prompt == "clinical terms"


def test_requested_model_is_ignored_not_rejected(client):
    """The served model is fixed by WHISPER_MODEL; callers may still send one."""
    response = client.post(
        "/v1/audio/transcriptions",
        files=_audio(),
        data={"model": "whisper-1"},
    )
    assert response.status_code == 200


def test_empty_upload_is_rejected(client):
    response = client.post(
        "/v1/audio/transcriptions",
        files={"file": ("empty.wav", b"", "audio/wav")},
    )
    assert response.status_code == 400
