import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.auth import AuthMode, AuthSettings
from backend.identity import CurrentIdentity
from backend.main import app

SUBJECT = {"X-Auth-Request-Subject": "user-1"}
IDENTITY = CurrentIdentity(
    user_id=uuid4(),
    account_id=uuid4(),
    issuer="issuer-test",
    subject="user-1",
    email=None,
    display_name=None,
)


class TrustedProxyGuardTest(unittest.TestCase):
    """With AUTH_MODE=trusted_proxy every route except the probes needs the
    proxy's identity headers, the WebSocket included."""

    def setUp(self) -> None:
        self.client = TestClient(app, raise_server_exceptions=False)
        self.client.__enter__()
        self.saved = (app.state.auth_settings, app.state.persistence.database)
        app.state.auth_settings = AuthSettings(
            mode=AuthMode.TRUSTED_PROXY, issuer="issuer-test"
        )
        app.state.persistence.database = object()
        resolve = patch("backend.identity.resolve_identity", return_value=IDENTITY)
        self.resolve = resolve.start()
        self.addCleanup(resolve.stop)

    def tearDown(self) -> None:
        app.state.auth_settings, app.state.persistence.database = self.saved
        self.client.__exit__(None, None, None)

    def test_application_routes_need_an_identity(self) -> None:
        for path in ("/api/report/generate", "/api/text/summarize", "/report/generate"):
            response = self.client.post(path, json={})
            self.assertEqual(response.status_code, 401, path)

    def test_probes_stay_open(self) -> None:
        for path in ("/api/health", "/health", "/api"):
            self.assertEqual(self.client.get(path).status_code, 200, path)
        self.assertNotEqual(self.client.get("/api/ready").status_code, 401)

    def test_identity_header_lets_requests_through(self) -> None:
        response = self.client.post("/api/report/generate", json={}, headers=SUBJECT)
        self.assertNotEqual(response.status_code, 401)
        me = self.client.get("/api/auth/me", headers=SUBJECT).json()
        self.assertEqual(me["subject"], "user-1")
        # The guard and the route share one resolution per request.
        self.assertEqual(self.resolve.call_count, 2)

    def test_websocket_needs_an_identity(self) -> None:
        with self.assertRaises(WebSocketDisconnect):
            with self.client.websocket_connect("/ws/transcribe") as ws:
                ws.receive_text()

    def test_websocket_with_identity_is_accepted(self) -> None:
        with patch("backend.main._transcription_client", return_value=None):
            with self.client.websocket_connect("/ws/transcribe", headers=SUBJECT) as ws:
                self.assertIn("error", ws.receive_text())


class DisabledAuthTest(unittest.TestCase):
    def test_routes_stay_open_without_auth(self) -> None:
        with TestClient(app, raise_server_exceptions=False) as client:
            response = client.post("/api/report/generate", json={})
        self.assertNotEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
