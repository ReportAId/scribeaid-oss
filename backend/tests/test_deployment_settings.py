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
            with TestClient(main.app) as client:
                response = client.get("/api/settings")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"reportHeader": None})

    def test_blank_header_is_null(self) -> None:
        self.assertIsNone(self.get({"REPORT_HEADER": "  "}).json()["reportHeader"])

    def test_header_keeps_lines_and_accepts_escaped_newlines(self) -> None:
        header = self.get({"REPORT_HEADER": "Clinica Esempio\\nVia Roma 1\nMilano"})
        self.assertEqual(
            header.json()["reportHeader"], "Clinica Esempio\nVia Roma 1\nMilano"
        )


if __name__ == "__main__":
    unittest.main()
