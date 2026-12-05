import shutil
import subprocess
import tempfile
import threading
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import main
from backend.main import app


class TranscribeRecordingEndpointTest(unittest.TestCase):
    def _post(self) -> "object":
        with TestClient(app) as client:
            return client.post(
                "/api/audio/transcribe-recording",
                files={"file": ("visit.webm", b"\x1a\x45\xdf\xa3" * 512, "audio/webm")},
            )

    def test_returns_the_text(self) -> None:
        with patch("backend.main._transcription_client", return_value=object()), patch(
            "backend.main._transcribe_recording", return_value="Testo completo."
        ) as mock_transcribe:
            res = self._post()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"text": "Testo completo."})
        self.assertEqual(mock_transcribe.call_args.args[2], "webm")

    def test_failure_is_a_502_without_details(self) -> None:
        with patch("backend.main._transcription_client", return_value=object()), patch(
            "backend.main._transcribe_recording", side_effect=RuntimeError("secret")
        ):
            res = self._post()
        self.assertEqual(res.status_code, 502)
        self.assertNotIn("secret", res.text)


class FakeTranscriptions:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.sizes: list[int] = []

    def create(self, **kwargs: object) -> types.SimpleNamespace:
        data = kwargs["file"].read()  # type: ignore[attr-defined]
        with self.lock:
            self.sizes.append(len(data))
        # Name each part after its length, so the order can be checked.
        seconds = round((len(data) - 44) / 32000)
        return types.SimpleNamespace(text=f"parte di {seconds}s")


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg is required")
class TranscribeRecordingSegmentsTest(unittest.TestCase):
    def test_long_recording_is_split_and_joined_in_order(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "visit.webm"
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-f", "lavfi",
                 "-i", "sine=frequency=300:duration=25", "-c:a", "libopus", str(source)],
                check=True,
            )
            transcriptions = FakeTranscriptions()
            client = types.SimpleNamespace(
                audio=types.SimpleNamespace(transcriptions=transcriptions)
            )
            with patch.object(main, "_RECORDING_SEGMENT_SECONDS", 10):
                text = main._transcribe_recording(client, source.read_bytes(), "webm")  # type: ignore[arg-type]

        self.assertEqual(len(transcriptions.sizes), 3)
        self.assertEqual(text, "parte di 10s parte di 10s parte di 5s")


if __name__ == "__main__":
    unittest.main()
