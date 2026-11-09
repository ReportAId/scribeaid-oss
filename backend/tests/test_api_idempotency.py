import unittest
import uuid

from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

from backend.api_contracts import install_api_error_handlers
from backend.api_idempotency import (
    in_progress_error,
    key_reused_error,
    request_fingerprint,
    require_idempotency_key,
)


def _command_app() -> FastAPI:
    test_app = FastAPI()
    install_api_error_handlers(test_app)
    router = APIRouter(prefix="/api/v1")

    @router.post("/commands")
    def run_command(key: str = Depends(require_idempotency_key)) -> dict[str, str]:
        return {"key": key}

    @router.post("/busy")
    def busy() -> None:
        raise in_progress_error()

    @router.post("/reused")
    def reused() -> None:
        raise key_reused_error()

    test_app.include_router(router)
    return test_app


class IdempotencyKeyTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(_command_app())

    def test_valid_key_reaches_the_handler(self) -> None:
        key = str(uuid.uuid4())
        response = self.client.post("/api/v1/commands", headers={"Idempotency-Key": key})

        self.assertEqual(response.json(), {"key": key})

    def test_missing_or_malformed_key_is_rejected(self) -> None:
        for headers in ({}, {"Idempotency-Key": ""}, {"Idempotency-Key": "a b"},
                        {"Idempotency-Key": "x" * 256}):
            response = self.client.post("/api/v1/commands", headers=headers)
            self.assertEqual(response.status_code, 400, headers)
            self.assertEqual(response.json()["error"]["code"], "idempotency_key_required")

    def test_conflict_errors_use_specific_codes(self) -> None:
        busy = self.client.post("/api/v1/busy")
        reused = self.client.post("/api/v1/reused")

        self.assertEqual((busy.status_code, busy.json()["error"]["code"]),
                         (409, "request_in_progress"))
        self.assertEqual((reused.status_code, reused.json()["error"]["code"]),
                         (422, "idempotency_key_reused"))


class RequestFingerprintTest(unittest.TestCase):
    def test_fingerprint_depends_on_owner_route_and_body(self) -> None:
        owner, other = uuid.uuid4(), uuid.uuid4()
        base = request_fingerprint(owner, "post", "/api/v1/x", b"{}")

        self.assertEqual(base, request_fingerprint(owner, "POST", "/api/v1/x", b"{}"))
        self.assertNotEqual(base, request_fingerprint(other, "POST", "/api/v1/x", b"{}"))
        self.assertNotEqual(base, request_fingerprint(owner, "POST", "/api/v1/y", b"{}"))
        self.assertNotEqual(base, request_fingerprint(owner, "POST", "/api/v1/x", b"{ }"))
        # Length-prefixing keeps field boundaries unambiguous.
        self.assertNotEqual(
            request_fingerprint(owner, "POST", "/a", b"b/c"),
            request_fingerprint(owner, "POST", "/a/b", b"/c"),
        )
