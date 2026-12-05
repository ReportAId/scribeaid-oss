from backend.tests.api_helpers import OwnerScopedAPITestCase


class DoctorAPITest(OwnerScopedAPITestCase):
    def test_profile_is_created_on_first_put_and_private_to_its_owner(self) -> None:
        self.assert_error(self.client.get("/api/v1/doctor", headers=self.owner_a), 404, "not_found")

        body = {"name": "Mario", "surname": "Rossi", "specialty": "Cardiologia", "initials": "MR"}
        created = self.client.put("/api/v1/doctor", json=body, headers=self.owner_a)
        self.assertEqual(created.status_code, 200, created.text)
        self.assertEqual(created.json()["surname"], "Rossi")
        self.assertTrue(created.json()["email"].endswith("@example.test"))

        updated = self.client.put(
            "/api/v1/doctor", json={**body, "specialty": "Medicina interna"}, headers=self.owner_a
        )
        self.assertEqual(updated.json()["id"], created.json()["id"])
        self.assertEqual(
            self.client.get("/api/v1/doctor", headers=self.owner_a).json()["specialty"],
            "Medicina interna",
        )
        self.assert_error(self.client.get("/api/v1/doctor", headers=self.owner_b), 404, "not_found")

    def test_config_round_trip_and_isolation(self) -> None:
        self.assert_error(self.client.get("/api/v1/config", headers=self.owner_a), 404, "not_found")

        data = {"patientIdentifier": "fiscalCode", "requireConsent": False}
        saved = self.client.put("/api/v1/config", json={"data": data}, headers=self.owner_a)
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual(self.client.get("/api/v1/config", headers=self.owner_a).json(), {"data": data})
        self.assert_error(self.client.get("/api/v1/config", headers=self.owner_b), 404, "not_found")

        deleted = self.client.delete("/api/v1/config", headers=self.owner_a)
        self.assertEqual(deleted.status_code, 204)
        self.assert_error(self.client.get("/api/v1/config", headers=self.owner_a), 404, "not_found")

    def test_profile_fields_are_validated(self) -> None:
        response = self.client.put("/api/v1/doctor", json={"name": "x" * 300}, headers=self.owner_a)
        self.assertEqual(response.status_code, 422)
