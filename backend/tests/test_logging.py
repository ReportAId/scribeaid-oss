import logging
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.visit_guard import VisitCheck

from backend.main import (
    MedicalReportSection,
    StructuredMedicalReport,
    _log_exception,
    app,
)


CLINICAL_MARKER = "CLINICAL_PAYLOAD_DO_NOT_LOG_7f39"


class TestClinicalPayloadLogging(unittest.TestCase):
    def test_exception_message_and_response_body_are_not_logged(self):
        error = RuntimeError(CLINICAL_MARKER)
        error.response = SimpleNamespace(  # type: ignore[attr-defined]
            status_code=502,
            text=CLINICAL_MARKER,
        )

        with self.assertLogs("reportaid_backend", level=logging.ERROR) as captured:
            _log_exception("provider_request_failed", error, status="failed")

        logs = "\n".join(captured.output)
        self.assertNotIn(CLINICAL_MARKER, logs)
        self.assertIn('error_type="RuntimeError"', logs)
        self.assertIn("http_status=502", logs)

    def test_transcription_payload_is_not_logged(self):
        transcription_client = SimpleNamespace(
            audio=SimpleNamespace(
                transcriptions=SimpleNamespace(
                    create=lambda **_: SimpleNamespace(text=CLINICAL_MARKER)
                )
            )
        )

        with patch(
            "backend.main._transcription_client", return_value=transcription_client
        ), self.assertLogs("reportaid_backend", level=logging.INFO) as captured:
            with TestClient(app) as client:
                response = client.post(
                    "/audio/transcribe",
                    files={
                        "file": (
                            f"{CLINICAL_MARKER}.wav",
                            CLINICAL_MARKER.encode(),
                            "audio/wav",
                        )
                    },
                    data={"language": CLINICAL_MARKER},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["text"], CLINICAL_MARKER)
        logs = "\n".join(captured.output)
        self.assertNotIn(CLINICAL_MARKER, logs)
        self.assertIn("event=audio_transcription_completed", logs)

    def test_report_payload_is_not_logged(self):
        generated_report = StructuredMedicalReport(
            sections=[
                MedicalReportSection(
                    id="clinical_notes",
                    title=CLINICAL_MARKER,
                    order=1,
                    content=CLINICAL_MARKER,
                )
            ]
        )
        payload = {
            "transcriptionText": CLINICAL_MARKER,
            "doctorNotes": CLINICAL_MARKER,
            "customTemplate": [
                {
                    "id": "clinical_notes",
                    "title": CLINICAL_MARKER,
                    "description": CLINICAL_MARKER,
                    "order": 1,
                }
            ],
        }

        with patch("backend.main._client", return_value=object()), patch(
            "backend.main.visit_guard.check_visit", return_value=VisitCheck("visit", "")
        ), patch(
            "backend.main._structured_completion", return_value=generated_report
        ), self.assertLogs("reportaid_backend", level=logging.INFO) as captured:
            with TestClient(app) as client:
                response = client.post("/report/generate", json=payload)

        self.assertEqual(response.status_code, 200)
        self.assertIn(CLINICAL_MARKER, response.json()["report"])
        logs = "\n".join(captured.output)
        self.assertNotIn(CLINICAL_MARKER, logs)
        self.assertIn("event=report_generation_completed", logs)


if __name__ == "__main__":
    unittest.main()
