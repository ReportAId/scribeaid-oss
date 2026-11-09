from backend.tests.api_helpers import OwnerScopedAPITestCase


class DeleteAccountAPITest(OwnerScopedAPITestCase):
    def fill(self, headers: dict[str, str]) -> dict[str, str]:
        c = self.client
        c.put("/api/v1/doctor", json={"name": "Anna", "surname": "Bianchi"}, headers=headers)
        c.put("/api/v1/config", json={"data": {"requireConsent": False}}, headers=headers)
        c.post(
            "/api/v1/templates",
            json={"name": "T", "sections": [{"id": "s", "title": "S"}]},
            headers=headers,
        )
        patient = c.post("/api/v1/patients", json={"email": "p@example.test"}, headers=headers).json()
        visit = c.post(
            "/api/v1/visits",
            json={"patient_id": patient["id"], "template_id": "default_0"},
            headers=headers,
        ).json()
        report = c.post(
            "/api/v1/reports",
            json={"visit_id": visit["id"], "template_id": "default_0", "sections": []},
            headers=headers,
        ).json()
        return {"patient": patient["id"], "visit": visit["id"], "report": report["id"]}

    def counts(self, headers: dict[str, str]) -> dict[str, int]:
        return {
            name: len(self.client.get(f"/api/v1/{name}", headers=headers).json()["items"])
            for name in ("templates", "patients", "visits", "reports")
        }

    def test_deletes_everything_of_the_owner_and_nothing_else(self) -> None:
        self.fill(self.owner_a)
        self.fill(self.owner_b)
        old_account = self.client.get("/api/v1/me", headers=self.owner_a).json()["account_id"]

        response = self.client.delete("/api/v1/account", params={"confirm": "true"}, headers=self.owner_a)
        self.assertEqual(response.status_code, 204, response.text)

        # Same sign-in, fresh empty account.
        me = self.client.get("/api/v1/me", headers=self.owner_a).json()
        self.assertNotEqual(me["account_id"], old_account)
        self.assertEqual(self.counts(self.owner_a), {"templates": 0, "patients": 0, "visits": 0, "reports": 0})
        self.assert_error(self.client.get("/api/v1/doctor", headers=self.owner_a), 404, "not_found")
        self.assert_error(self.client.get("/api/v1/config", headers=self.owner_a), 404, "not_found")
        # The other owner is untouched.
        self.assertEqual(self.counts(self.owner_b), {"templates": 1, "patients": 1, "visits": 1, "reports": 1})

    def test_requires_explicit_confirmation(self) -> None:
        self.fill(self.owner_a)
        self.assert_error(
            self.client.delete("/api/v1/account", headers=self.owner_a), 400, "confirmation_required"
        )
        self.assertEqual(self.counts(self.owner_a)["visits"], 1)
