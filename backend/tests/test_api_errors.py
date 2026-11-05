import unittest

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.testclient import TestClient

from backend.api_contracts import install_api_error_handlers
from backend.main import app

CLINICAL_MARKER = "patient-has-diabetes"


def _contract_app() -> FastAPI:
    test_app = FastAPI()
    install_api_error_handlers(test_app)
    router = APIRouter()

    @router.get("/api/v1/items")
    def list_items(limit: int) -> dict[str, int]:
        return {"limit": limit}

    @router.get("/legacy")
    def legacy() -> None:
        raise HTTPException(status_code=409, detail="legacy conflict")

    test_app.include_router(router)
    return test_app


class APIErrorEnvelopeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(_contract_app())

    def test_validation_error_uses_envelope_without_echoing_input(self) -> None:
        response = self.client.get("/api/v1/items", params={"limit": CLINICAL_MARKER})

        self.assertEqual(response.status_code, 422)
        error = response.json()["error"]
        self.assertEqual(error["code"], "validation_error")
        self.assertEqual(error["details"][0]["field"], "query.limit")
        self.assertNotIn(CLINICAL_MARKER, response.text)

    def test_unknown_v1_route_is_not_found_envelope(self) -> None:
        response = self.client.get("/api/v1/does-not-exist")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_legacy_routes_keep_default_shape(self) -> None:
        self.assertEqual(
            self.client.get("/legacy").json(), {"detail": "legacy conflict"}
        )
        self.assertIn("detail", self.client.get("/missing").json())


class MainAppErrorHandlersTest(unittest.TestCase):
    def test_backend_app_installs_the_envelope(self) -> None:
        with TestClient(app) as client:
            response = client.get("/api/v1/does-not-exist")

        self.assertEqual(response.json()["error"]["code"], "not_found")
