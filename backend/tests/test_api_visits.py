from backend.tests.api_helpers import OwnerScopedAPITestCase


class VisitsAPITest(OwnerScopedAPITestCase):
    def patient(self, headers: dict[str, str]) -> str:
        response = self.client.post(
            "/api/v1/patients", json={"email": "p@example.test"}, headers=headers
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["id"]

    def visit(self, patient_id: str, headers: dict[str, str]):
        return self.client.post(
            "/api/v1/visits",
            json={"patient_id": patient_id, "template_id": "default_0"},
            headers=headers,
        )

    def test_create_update_and_list_by_patient(self) -> None:
        patient_id = self.patient(self.owner_a)
        created = self.visit(patient_id, self.owner_a)
        self.assertEqual(created.status_code, 201, created.text)
        visit = created.json()
        self.assertIsNone(visit["report_id"])
        self.assertIsNone(visit["transcription"])

        updated = self.client.patch(
            f"/api/v1/visits/{visit['id']}",
            json={"transcription": "Buongiorno dottore", "notes": "[]"},
            headers=self.owner_a,
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["transcription"], "Buongiorno dottore")
        self.assertEqual(updated.json()["template_id"], "default_0")

        other_patient = self.patient(self.owner_a)
        self.visit(other_patient, self.owner_a)
        listed = self.client.get(
            "/api/v1/visits", params={"patient_id": patient_id}, headers=self.owner_a
        ).json()["items"]
        self.assertEqual([v["id"] for v in listed], [visit["id"]])
        everything = self.client.get("/api/v1/visits", headers=self.owner_a).json()["items"]
        self.assertEqual(len(everything), 2)

    def test_visits_are_private_to_their_owner(self) -> None:
        patient_id = self.patient(self.owner_a)
        visit = self.visit(patient_id, self.owner_a).json()

        self.assert_error(
            self.client.get(f"/api/v1/visits/{visit['id']}", headers=self.owner_b), 404, "not_found"
        )
        self.assert_error(
            self.client.patch(
                f"/api/v1/visits/{visit['id']}", json={"notes": "x"}, headers=self.owner_b
            ),
            404,
            "not_found",
        )
        self.assertEqual(self.client.get("/api/v1/visits", headers=self.owner_b).json()["items"], [])
        # Owner B cannot attach a visit to owner A's patient either.
        self.assert_error(self.visit(patient_id, self.owner_b), 404, "not_found")
