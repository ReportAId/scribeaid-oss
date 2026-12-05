import unittest

from fastapi.testclient import TestClient

from backend.main import app
from backend.tests.api_helpers import OwnerScopedAPITestCase


class MeWithoutAuthTest(unittest.TestCase):
    def test_me_requires_trusted_proxy_mode(self) -> None:
        with TestClient(app) as client:
            response = client.get("/api/v1/me")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"]["code"], "unauthenticated")


class MeIntegrationTest(OwnerScopedAPITestCase):
    def test_me_is_stable_and_scoped_to_each_owner(self) -> None:
        first = self.client.get("/api/v1/me", headers=self.owner_a)
        again = self.client.get("/api/v1/me", headers=self.owner_a)
        other = self.client.get("/api/v1/me", headers=self.owner_b)

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json(), again.json())
        self.assertNotEqual(first.json()["account_id"], other.json()["account_id"])

    def test_me_without_subject_is_unauthenticated(self) -> None:
        self.assert_error(self.client.get("/api/v1/me"), 401, "unauthenticated")
