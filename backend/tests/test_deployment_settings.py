"""The deployment-wide report header comes from REPORT_HEADER."""

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import main


class DeploymentSettingsTest(unittest.TestCase):
    def get(self, env):
        with patch.dict(os.environ, env, clear=False):
            # main.app at call time: test_cors reloads the module.
            with TestClient(main.app) as client:
                return client.get("/api/settings")

    def test_unset_header_is_null(self) -> None:
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("REPORT_HEADER", None)
            os.environ.pop("REPORT_LOGO_URL", None)
            with TestClient(main.app) as client:
                response = client.get("/api/settings")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"reportHeader": None, "reportLogo": None})

    def test_blank_header_is_null(self) -> None:
        self.assertIsNone(self.get({"REPORT_HEADER": "  "}).json()["reportHeader"])

    def test_header_keeps_lines_and_accepts_escaped_newlines(self) -> None:
        header = self.get({"REPORT_HEADER": "Clinica Esempio\\nVia Roma 1\nMilano"})
        self.assertEqual(
            header.json()["reportHeader"], "Clinica Esempio\nVia Roma 1\nMilano"
        )

    def test_logo_accepts_https_and_data_urls_only(self) -> None:
        for url in ["https://example.org/logo.png", "data:image/png;base64,AAAA"]:
            self.assertEqual(
                self.get({"REPORT_LOGO_URL": url}).json()["reportLogo"], url
            )
        for url in ["http://example.org/logo.png", "javascript:alert(1)"]:
            self.assertIsNone(self.get({"REPORT_LOGO_URL": url}).json()["reportLogo"])


if __name__ == "__main__":
    unittest.main()
