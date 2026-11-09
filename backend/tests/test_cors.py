import importlib
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

HEADERS = {"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"}


class CorsTest(unittest.TestCase):
    def preflight(self, env: dict[str, str], origin: str = "https://evil.example"):
        with patch.dict(os.environ, env, clear=False):
            import backend.main as main

            main = importlib.reload(main)
            with TestClient(main.app) as client:
                return client.options(
                    "/api/report/generate", headers={**HEADERS, "Origin": origin}
                )

    def test_any_origin_never_gets_credentials_by_default(self) -> None:
        response = self.preflight({"CORS_ALLOW_ORIGINS": ""})
        self.assertNotEqual(response.headers.get("access-control-allow-credentials"), "true")

    def test_listed_origins_get_credentials_others_do_not(self) -> None:
        listed = self.preflight({"CORS_ALLOW_ORIGINS": "https://app.example"}, "https://app.example")
        self.assertEqual(listed.headers.get("access-control-allow-origin"), "https://app.example")
        self.assertEqual(listed.headers.get("access-control-allow-credentials"), "true")
        other = self.preflight({"CORS_ALLOW_ORIGINS": "https://app.example"})
        self.assertIsNone(other.headers.get("access-control-allow-origin"))

    @classmethod
    def tearDownClass(cls) -> None:
        import backend.main as main

        importlib.reload(main)
