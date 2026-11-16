"""A failed or empty provider answer is a 502, never an empty 200."""

import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend import main

PATIENT = {
    "patient": {"name": "Mario Rossi", "dateOfBirth": "1970-01-01"},
    "reports": [{"date": "2026-01-01", "content": "Visita di controllo."}],
}


def _client_answering(content):
    client = MagicMock()
    client.chat.completions.create.return_value = SimpleNamespace(
        usage=None,
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(content=content), finish_reason="length"
            )
        ],
    )
    return client


class TextGenerationErrorsTest(unittest.TestCase):
    def setUp(self) -> None:
        # main.app at call time: test_cors reloads the module.
        self.http = TestClient(main.app).__enter__()
        self.addCleanup(self.http.__exit__, None, None, None)

    def post_summary(self, client):
        with patch("backend.main._client", return_value=client):
            return self.http.post("/api/patient/summary", json=PATIENT)

    def test_provider_error_is_502(self) -> None:
        client = MagicMock()
        client.chat.completions.create.side_effect = RuntimeError("down")
        response = self.post_summary(client)
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("down", response.text)

    def test_empty_answer_is_502(self) -> None:
        self.assertEqual(self.post_summary(_client_answering("")).status_code, 502)

    def test_unparseable_summary_is_502_not_raw_text(self) -> None:
        response = self.post_summary(_client_answering("Riassunto: forse ok"))
        self.assertEqual(response.status_code, 502)

    def test_empty_summary_field_is_502(self) -> None:
        answer = '{"summary": " ", "primaryConditions": []}'
        self.assertEqual(self.post_summary(_client_answering(answer)).status_code, 502)

    def test_valid_summary_passes_through(self) -> None:
        answer = '{"summary": "Iperteso in terapia.", "primaryConditions": ["Ipertensione", 3]}'
        response = self.post_summary(_client_answering(answer))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"summary": "Iperteso in terapia.", "primaryConditions": ["Ipertensione"]},
        )

    def test_other_text_endpoints_fail_the_same_way(self) -> None:
        with patch("backend.main._client", return_value=_client_answering("")):
            response = self.http.post(
                "/api/text/summarize", json={"transcriptionText": "Dolore al petto."}
            )
        self.assertEqual(response.status_code, 502)


if __name__ == "__main__":
    unittest.main()
