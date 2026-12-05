import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import visit_guard
from backend.main import REPORT_SECTION_TEMPLATES, StructuredMedicalReport, app


class ReportFlowTest(unittest.TestCase):
    def _post(self, check, **extra):
        payload = {
            "transcriptionText": "Il paziente riferisce cefalea.",
            "customTemplate": [dict(s) for s in REPORT_SECTION_TEMPLATES],
            **extra,
        }
        with (
            patch("backend.main._client", return_value=object()),
            patch(
                "backend.main.visit_guard.check_visit", return_value=check
            ) as mock_check,
            patch("backend.main._structured_completion") as mock_report,
        ):
            mock_report.side_effect = RuntimeError("report not mocked")
            with TestClient(app, raise_server_exceptions=False) as client:
                response = client.post("/api/report/generate", json=payload)
        data = response.json() if response.status_code == 200 else {}
        return data, mock_check, mock_report

    def test_uncertain_and_failed_checks_wait_for_confirmation(self) -> None:
        for verdict in ("uncertain", "check_failed"):
            data, _, mock_report = self._post(
                visit_guard.VisitCheck(verdict, "Perché.")
            )
            self.assertEqual(data["visit_check"]["verdict"], verdict)
            self.assertEqual(data["sections"], [])
            self.assertNotIn("is_medical", data)
            # The report runs alongside the check; a blocked check discards it.
            mock_report.assert_called_once()

    def test_confirmed_request_skips_the_check(self) -> None:
        _, mock_check, mock_report = self._post(
            visit_guard.VisitCheck("uncertain", ""), confirmed=True
        )
        mock_check.assert_not_called()
        mock_report.assert_called_once()


    def test_check_and_report_run_at_the_same_time(self) -> None:
        delay = 0.5

        def slow_check(*_args):
            time.sleep(delay)
            return visit_guard.VisitCheck("visit", "")

        def slow_report(*_args, **_kwargs):
            time.sleep(delay)
            return StructuredMedicalReport(sections=[])

        payload = {
            "transcriptionText": "Il paziente riferisce cefalea.",
            "customTemplate": [dict(s) for s in REPORT_SECTION_TEMPLATES],
        }
        with (
            patch("backend.main._client", return_value=object()),
            patch("backend.main.visit_guard.check_visit", side_effect=slow_check),
            patch("backend.main._structured_completion", side_effect=slow_report),
            TestClient(app) as client,
        ):
            started = time.monotonic()
            response = client.post("/api/report/generate", json=payload)
            elapsed = time.monotonic() - started

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["visit_check"]["verdict"], "visit")
        # In sequence it would take 2 * delay.
        self.assertLess(elapsed, delay * 1.6)

if __name__ == "__main__":
    unittest.main()
