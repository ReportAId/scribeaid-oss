"""Shared helpers for ``/api/v1`` integration tests.

``OwnerScopedAPITestCase`` starts the backend in Postgres + trusted-proxy mode against
``TEST_DATABASE_URL`` and exposes two independent signed-in owners. Every owner-scoped
endpoint should have a test proving that ``owner_b`` cannot read or change ``owner_a``'s data.
"""

import os
import unittest
import uuid
from pathlib import Path
from typing import Any
from unittest.mock import patch

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from backend.main import app

TEST_ISSUER = "issuer-api-tests"


@unittest.skipUnless(
    os.getenv("TEST_DATABASE_URL"),
    "TEST_DATABASE_URL is required for API integration tests",
)
class OwnerScopedAPITestCase(unittest.TestCase):
    client: TestClient
    owner_a: dict[str, str]
    owner_b: dict[str, str]

    def setUp(self) -> None:
        env = {
            "STORAGE_MODE": "postgres",
            "DATABASE_URL": os.environ["TEST_DATABASE_URL"],
            "AUTH_MODE": "trusted_proxy",
            "AUTH_ISSUER": TEST_ISSUER,
        }
        patcher = patch.dict(os.environ, env, clear=False)
        patcher.start()
        self.addCleanup(patcher.stop)
        backend_dir = Path(__file__).resolve().parents[1]
        alembic = Config(str(backend_dir / "alembic.ini"))
        alembic.set_main_option("script_location", str(backend_dir / "migrations"))
        command.upgrade(alembic, "head")

        self.client = self.enterContext(TestClient(app))
        self.owner_a = self.owner_headers("owner-a")
        self.owner_b = self.owner_headers("owner-b")

    @staticmethod
    def owner_headers(label: str) -> dict[str, str]:
        """Headers for a brand-new owner; unique per call so tests never share data."""
        subject = f"{label}-{uuid.uuid4()}"
        return {
            "X-Auth-Request-Subject": subject,
            "X-Auth-Request-Email": f"{subject}@example.test",
        }

    def assert_error(self, response: Any, status_code: int, code: str) -> None:
        self.assertEqual(response.status_code, status_code, response.text)
        self.assertEqual(response.json()["error"]["code"], code)
