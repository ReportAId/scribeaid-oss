import os
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from backend.main import app


class MeWithoutAuthTest(unittest.TestCase):
    def test_me_requires_trusted_proxy_mode(self) -> None:
        with TestClient(app) as client:
            response = client.get("/api/v1/me")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"]["code"], "unauthenticated")


@unittest.skipUnless(
    os.getenv("TEST_DATABASE_URL"),
    "TEST_DATABASE_URL is required for API integration tests",
)
class MeIntegrationTest(unittest.TestCase):
    def setUp(self) -> None:
        env = {
            "STORAGE_MODE": "postgres",
            "DATABASE_URL": os.environ["TEST_DATABASE_URL"],
            "AUTH_MODE": "trusted_proxy",
            "AUTH_ISSUER": "issuer-api-v1",
        }
        patcher = patch.dict(os.environ, env, clear=False)
        patcher.start()
        self.addCleanup(patcher.stop)
        backend_dir = Path(__file__).resolve().parents[1]
        alembic = Config(str(backend_dir / "alembic.ini"))
        alembic.set_main_option("script_location", str(backend_dir / "migrations"))
        command.upgrade(alembic, "head")

    def test_me_returns_the_current_owner(self) -> None:
        subject = f"api-v1-me-{uuid.uuid4()}"
        headers = {
            "X-Auth-Request-Subject": subject,
            "X-Auth-Request-Email": "me@example.test",
        }
        with TestClient(app) as client:
            response = client.get("/api/v1/me", headers=headers)
            again = client.get("/api/v1/me", headers=headers)
            missing = client.get("/api/v1/me")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["email"], "me@example.test")
        self.assertEqual(response.json(), again.json())
        self.assertEqual(missing.status_code, 401)
        self.assertEqual(missing.json()["error"]["code"], "unauthenticated")
