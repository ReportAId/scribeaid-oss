import os
import unittest
from pathlib import Path
from unittest.mock import patch

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from backend.auth import AuthMode, AuthSettings
from backend.main import app


class AuthSettingsTest(unittest.TestCase):
    def test_disabled_is_the_default(self) -> None:
        settings = AuthSettings.from_env({})

        self.assertEqual(settings.mode, AuthMode.DISABLED)
        self.assertIsNone(settings.issuer)

    def test_trusted_proxy_requires_an_issuer(self) -> None:
        with self.assertRaisesRegex(ValueError, "AUTH_ISSUER is required"):
            AuthSettings.from_env({"AUTH_MODE": "trusted_proxy"})

    def test_proxy_headers_can_be_configured(self) -> None:
        settings = AuthSettings.from_env(
            {
                "AUTH_MODE": "trusted_proxy",
                "AUTH_ISSUER": "issuer-a",
                "AUTH_SUBJECT_HEADER": "X-User-Id",
                "AUTH_EMAIL_HEADER": "X-User-Email",
                "AUTH_NAME_HEADER": "X-User-Name",
            }
        )

        self.assertEqual(settings.subject_header, "X-User-Id")
        self.assertEqual(settings.email_header, "X-User-Email")
        self.assertEqual(settings.name_header, "X-User-Name")

    def test_trusted_proxy_cannot_start_with_local_storage(self) -> None:
        with patch.dict(
            os.environ,
            {
                "AUTH_MODE": "trusted_proxy",
                "AUTH_ISSUER": "issuer-a",
                "STORAGE_MODE": "local",
            },
            clear=False,
        ):
            with self.assertRaisesRegex(
                RuntimeError, "STORAGE_MODE=postgres is required"
            ):
                with TestClient(app):
                    pass


@unittest.skipUnless(
    os.getenv("TEST_DATABASE_URL"),
    "TEST_DATABASE_URL is required for identity integration tests",
)
class IdentityIntegrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.database_url = os.environ["TEST_DATABASE_URL"]
        cls.backend_dir = Path(__file__).resolve().parents[1]
        cls.alembic = Config(str(cls.backend_dir / "alembic.ini"))
        cls.alembic.set_main_option(
            "script_location", str(cls.backend_dir / "migrations")
        )
        cls.previous_storage_mode = os.environ.get("STORAGE_MODE")
        cls.previous_database_url = os.environ.get("DATABASE_URL")
        os.environ["STORAGE_MODE"] = "postgres"
        os.environ["DATABASE_URL"] = cls.database_url
        command.upgrade(cls.alembic, "head")

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.previous_storage_mode is None:
            os.environ.pop("STORAGE_MODE", None)
        else:
            os.environ["STORAGE_MODE"] = cls.previous_storage_mode
        if cls.previous_database_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = cls.previous_database_url

    def test_trusted_proxy_provisions_idempotently_and_updates_email(self) -> None:
        subject = "identity-test-subject"
        auth_env = {
            "AUTH_MODE": "trusted_proxy",
            "AUTH_ISSUER": "issuer-a",
        }

        with patch.dict(os.environ, auth_env, clear=False):
            with TestClient(app) as client:
                missing = client.get(
                    "/api/auth/me",
                    headers={"X-Auth-Request-Email": "attacker@example.test"},
                )
                first = client.get(
                    "/api/auth/me",
                    headers={
                        "X-Auth-Request-Subject": subject,
                        "X-Auth-Request-Email": "first@example.test",
                        "X-Auth-Request-User": "First User",
                    },
                )
                second = client.get(
                    "/api/auth/me",
                    headers={
                        "X-Auth-Request-Subject": subject,
                        "X-Auth-Request-Email": "changed@example.test",
                        "X-Auth-Request-User": "First User",
                    },
                )

        self.assertEqual(missing.status_code, 401)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertNotEqual(first.json()["user_id"], "")
        self.assertEqual(first.json()["user_id"], second.json()["user_id"])
        self.assertEqual(first.json()["account_id"], second.json()["account_id"])
        self.assertEqual(second.json()["email"], "changed@example.test")

    def test_an_opaque_user_id_is_not_stored_as_email_or_name(self) -> None:
        # oauth2-proxy with --oidc-email-claim=sub sends the provider's user id
        # in the email header, and the same header is the default name header.
        subject = "068bfe9f-opaque-subject"
        auth_env = {
            "AUTH_MODE": "trusted_proxy",
            "AUTH_ISSUER": "issuer-opaque",
            "AUTH_SUBJECT_HEADER": "X-Auth-Request-User",
        }
        with patch.dict(os.environ, auth_env, clear=False):
            with TestClient(app) as client:
                me = client.get(
                    "/api/auth/me",
                    headers={"X-Auth-Request-User": subject, "X-Auth-Request-Email": subject},
                )

        self.assertEqual(me.status_code, 200, me.text)
        self.assertIsNone(me.json()["email"])
        self.assertIsNone(me.json()["display_name"])

    def test_same_subject_from_another_issuer_gets_another_account(self) -> None:
        subject = "same-subject-different-issuer"
        responses = []

        for issuer in ("issuer-a", "issuer-b"):
            with patch.dict(
                os.environ,
                {"AUTH_MODE": "trusted_proxy", "AUTH_ISSUER": issuer},
                clear=False,
            ):
                with TestClient(app) as client:
                    responses.append(
                        client.get(
                            "/api/auth/me",
                            headers={"X-Auth-Request-Subject": subject},
                        )
                    )

        self.assertEqual([response.status_code for response in responses], [200, 200])
        self.assertNotEqual(
            responses[0].json()["account_id"], responses[1].json()["account_id"]
        )
        self.assertNotEqual(
            responses[0].json()["user_id"], responses[1].json()["user_id"]
        )

    def test_disabled_mode_does_not_require_proxy_headers(self) -> None:
        with patch.dict(os.environ, {"AUTH_MODE": "disabled"}, clear=False):
            with TestClient(app) as client:
                response = client.get("/api/auth/me")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"authenticated": False})


if __name__ == "__main__":
    unittest.main()
