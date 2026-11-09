import unittest

from fastapi.testclient import TestClient

from backend.main import app


class NoRuntimeConfigEndpointsTest(unittest.TestCase):
    """The server's LLM key and model come from its environment only: no route
    may change them (they used to be writable without any authentication)."""

    def test_config_and_connection_test_routes_do_not_exist(self) -> None:
        with TestClient(app) as client:
            for method, path in [
                ("post", "/config/update"),
                ("post", "/api/config/update"),
                ("get", "/connection/test"),
                ("get", "/api/connection/test"),
            ]:
                response = client.request(method.upper(), path, json={"apiKey": "x"})
                self.assertIn(response.status_code, (404, 405), path)
