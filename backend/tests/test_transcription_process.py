import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.visit_guard import VisitCheck

from backend.main import (
    app,
    MedicalReportSection,
    StructuredMedicalReport,
)


class TranscriptionProcessEndpointTest(unittest.TestCase):
    def test_process_transcription_returns_sections_from_ai(self) -> None:
        with patch("backend.main._client") as mock_client, patch(
            "backend.main._structured_completion"
        ) as mock_completion, patch(
            "backend.main.visit_guard.check_visit"
        ) as mock_responses_text:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("visit", "")
            mock_completion.return_value = StructuredMedicalReport(
                sections=[
                    MedicalReportSection(
                        id="subjective",
                        title="Soggettivo",
                        content="Il paziente riferisce dolore lieve.",
                        order=1,
                    ),
                    MedicalReportSection(
                        id="objective",
                        title="Obiettivo",
                        content="Parametri vitali nella norma.",
                        order=2,
                    ),
                ]
            )

            payload = {
                "transcription": "Visita di controllo.",
                "doctorNotes": "Note sintetiche.",
                "customTemplate": [
                    {
                        "id": "subjective",
                        "title": "Soggettivo",
                        "description": "Valutazione soggettiva",
                        "order": 1,
                    },
                    {
                        "id": "objective",
                        "title": "Obiettivo",
                        "description": "Valutazione obiettiva",
                        "order": 2,
                    },
                ],
            }

            with TestClient(app) as client:
                response = client.post("/transcription/process", json=payload)

            self.assertEqual(response.status_code, 200)
            data = response.json()

            self.assertIn("sections", data)
            self.assertEqual(len(data["sections"]), 2)
            returned_ids = [section["id"] for section in data["sections"]]
            self.assertEqual(returned_ids, ["subjective", "objective"])
            returned_contents = [section["content"] for section in data["sections"]]
            self.assertEqual(
                returned_contents,
                [
                    "Il paziente riferisce dolore lieve.",
                    "Parametri vitali nella norma.",
                ],
            )
            mock_completion.assert_called_once()


if __name__ == "__main__":
    unittest.main()
