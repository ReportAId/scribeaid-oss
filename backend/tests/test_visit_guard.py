import unittest
from unittest.mock import MagicMock

import httpx
import openai

from backend import visit_guard

_REQUEST = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")


def _status_error(cls, status):
    return cls("x", response=httpx.Response(status, request=_REQUEST), body=None)


class ParseVerdictTest(unittest.TestCase):
    def test_labels_and_reason(self) -> None:
        for raw, verdict in [
            ("VISITA\nMedico e paziente.", "visit"),
            ("dettatura", "dictation"),
            ("**DUBBIO**\nTroppo breve.", "uncertain"),
            ("NON VISITA\nPodcast.", "not_visit"),
        ]:
            check = visit_guard.parse_verdict(raw)
            self.assertEqual(check.verdict, verdict, raw)
        self.assertEqual(visit_guard.parse_verdict("VISITA\nMotivo.").reason, "Motivo.")

    def test_unknown_answer_is_a_failed_check(self) -> None:
        check = visit_guard.parse_verdict("Forse sì")
        self.assertEqual(
            (check.verdict, check.error), ("check_failed", "invalid_response")
        )


class CheckFailureTest(unittest.TestCase):
    def test_each_error_kind_is_explained(self) -> None:
        cases = [
            (openai.APITimeoutError(request=_REQUEST), "timeout"),
            (openai.APIConnectionError(request=_REQUEST), "unavailable"),
            (_status_error(openai.RateLimitError, 429), "rate_limited"),
            (_status_error(openai.AuthenticationError, 401), "configuration"),
            (_status_error(openai.InternalServerError, 503), "unavailable"),
            (ValueError("boom"), "unexpected"),
        ]
        for exc, error in cases:
            client = MagicMock()
            client.chat.completions.create.side_effect = exc
            check = visit_guard.check_visit(client, "gpt-4.1-mini", "testo")
            self.assertEqual((check.verdict, check.error), ("check_failed", error))
            self.assertIn("Non è stato possibile verificare", check.reason)


if __name__ == "__main__":
    unittest.main()
