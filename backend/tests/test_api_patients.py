from backend.tests.api_helpers import OwnerScopedAPITestCase

FISCAL_CODE = "RSSMRA80A01H501U"


class PatientsAPITest(OwnerScopedAPITestCase):
    def create(self, body: dict, headers: dict[str, str]):
        return self.client.post("/api/v1/patients", json=body, headers=headers)

    def test_create_and_find_by_fiscal_code_or_email(self) -> None:
        by_code = self.create({"fiscal_code": f" {FISCAL_CODE.lower()} ", "name": "MRA"}, self.owner_a)
        self.assertEqual(by_code.status_code, 201, by_code.text)
        self.assertEqual(by_code.json()["fiscal_code"], FISCAL_CODE)
        self.assertEqual(by_code.json()["email"], "")

        by_email = self.create({"email": "paziente@example.test"}, self.owner_a)
        self.assertEqual(by_email.status_code, 201, by_email.text)

        found = self.client.get(
            "/api/v1/patients", params={"fiscal_code": FISCAL_CODE.lower()}, headers=self.owner_a
        ).json()["items"]
        self.assertEqual([p["id"] for p in found], [by_code.json()["id"]])
        found = self.client.get(
            "/api/v1/patients", params={"email": "paziente@example.test"}, headers=self.owner_a
        ).json()["items"]
        self.assertEqual([p["id"] for p in found], [by_email.json()["id"]])
        everyone = self.client.get("/api/v1/patients", headers=self.owner_a).json()["items"]
        self.assertEqual(len(everyone), 2)

    def test_patients_are_private_to_their_owner(self) -> None:
        patient = self.create({"fiscal_code": FISCAL_CODE}, self.owner_a).json()
        self.assert_error(
            self.client.get(f"/api/v1/patients/{patient['id']}", headers=self.owner_b), 404, "not_found"
        )
        self.assert_error(
            self.client.patch(
                f"/api/v1/patients/{patient['id']}", json={"summary": "x"}, headers=self.owner_b
            ),
            404,
            "not_found",
        )
        found = self.client.get(
            "/api/v1/patients", params={"fiscal_code": FISCAL_CODE}, headers=self.owner_b
        ).json()["items"]
        self.assertEqual(found, [])

    def test_summary_and_pathologies_update(self) -> None:
        patient = self.create({"email": "p@example.test"}, self.owner_a).json()
        updated = self.client.patch(
            f"/api/v1/patients/{patient['id']}",
            json={"summary": "Iperteso", "pathologies": ["Ipertensione"]},
            headers=self.owner_a,
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["pathologies"], ["Ipertensione"])
        self.assertEqual(updated.json()["email"], "p@example.test")

    def test_a_patient_needs_an_identifier(self) -> None:
        self.assertEqual(self.create({"name": "Senza"}, self.owner_a).status_code, 422)
