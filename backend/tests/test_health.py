import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app, readiness_registry


class HealthEndpointTest(unittest.TestCase):
    def tearDown(self) -> None:
        readiness_registry.unregister("database")

    def test_liveness_does_not_call_external_services(self) -> None:
        with patch(
            "backend.main._client",
            side_effect=AssertionError("OpenAI must not be called by liveness"),
        ):
            with TestClient(app) as client:
                response = client.get("/health")
                api_response = client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "healthy")
        self.assertEqual(api_response.status_code, 200)

    def test_readiness_is_ready_without_registered_dependencies(self) -> None:
        with TestClient(app) as client:
            response = client.get("/ready")
            api_response = client.get("/api/ready")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ready")
        self.assertEqual(response.json()["checks"], {})
        self.assertEqual(api_response.status_code, 200)

    def test_readiness_returns_503_for_unavailable_dependency(self) -> None:
        with TestClient(app) as client:
            readiness_registry.register("database", lambda: False)
            response = client.get("/ready")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["status"], "not_ready")
        self.assertEqual(response.json()["checks"], {"database": "not_ready"})

    def test_readiness_returns_503_when_dependency_check_raises(self) -> None:
        def failing_check() -> bool:
            raise RuntimeError("database unavailable")

        with TestClient(app) as client:
            readiness_registry.register("database", failing_check)
            response = client.get("/ready")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["checks"], {"database": "not_ready"})


if __name__ == "__main__":
    unittest.main()
