import base64
import json
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app


def _chunk(size: int) -> str:
    return json.dumps(
        {
            "type": "audio_chunk",
            "audio": base64.b64encode(b"\x00" * size).decode(),
            "mime": "audio/webm",
        }
    )


class TranscriptionWebSocketTest(unittest.TestCase):
    def test_tiny_chunks_are_skipped_and_real_chunks_transcribed(self) -> None:
        with patch("backend.main._transcription_client") as mock_client, patch(
            "backend.main._transcribe_audio_chunk"
        ) as mock_transcribe:
            mock_client.return_value = object()
            mock_transcribe.return_value = "Buongiorno dottore."

            with TestClient(app) as client:
                with client.websocket_connect("/transcribe") as ws:
                    ws.send_text(_chunk(110))
                    ws.send_text(_chunk(4096))
                    chunk = json.loads(ws.receive_text())
                    ws.send_text(json.dumps({"type": "stop"}))
                    final = json.loads(ws.receive_text())

        self.assertEqual(mock_transcribe.call_count, 1)
        self.assertEqual(mock_transcribe.call_args.args[2], "webm")
        self.assertEqual(chunk["type"], "transcription_chunk")
        self.assertEqual(chunk["text"], "Buongiorno dottore.")
        self.assertEqual(
            final, {"type": "final_transcription", "text": "Buongiorno dottore."}
        )

    def test_failed_chunk_reports_error_and_session_continues(self) -> None:
        with patch("backend.main._transcription_client") as mock_client, patch(
            "backend.main._transcribe_audio_chunk"
        ) as mock_transcribe:
            mock_client.return_value = object()
            mock_transcribe.side_effect = [RuntimeError("boom"), "Seconda parte."]

            with TestClient(app) as client:
                with client.websocket_connect("/transcribe") as ws:
                    ws.send_text(_chunk(4096))
                    error = json.loads(ws.receive_text())
                    ws.send_text(_chunk(4096))
                    chunk = json.loads(ws.receive_text())
                    ws.send_text(json.dumps({"type": "stop"}))
                    final = json.loads(ws.receive_text())

        self.assertEqual(error["type"], "error")
        self.assertEqual(chunk["text"], "Seconda parte.")
        self.assertEqual(final["text"], "Seconda parte.")


if __name__ == "__main__":
    unittest.main()
