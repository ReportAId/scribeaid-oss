from backend.tests.api_helpers import OwnerScopedAPITestCase

SECTIONS = [
    {"id": "anamnesi", "title": "Anamnesi", "description": "", "content": "Febbre.", "order": 1},
    {"id": "conclusioni", "title": "Conclusioni", "description": "", "content": "Riposo.", "order": 2},
]


class ReportsAPITest(OwnerScopedAPITestCase):
    def visit(self, headers: dict[str, str]) -> str:
        patient = self.client.post(
            "/api/v1/patients", json={"email": "p@example.test"}, headers=headers
        ).json()
        visit = self.client.post(
            "/api/v1/visits",
            json={"patient_id": patient["id"], "template_id": "default_0"},
            headers=headers,
        )
        self.assertEqual(visit.status_code, 201, visit.text)
        return visit.json()["id"]

    def report(self, visit_id: str, headers: dict[str, str]):
        return self.client.post(
            "/api/v1/reports",
            json={"visit_id": visit_id, "template_id": "default_0", "content": "", "sections": SECTIONS},
            headers=headers,
        )

    def test_create_links_the_visit_and_only_once(self) -> None:
        visit_id = self.visit(self.owner_a)
        created = self.report(visit_id, self.owner_a)
        self.assertEqual(created.status_code, 201, created.text)
        report = created.json()

        visit = self.client.get(f"/api/v1/visits/{visit_id}", headers=self.owner_a).json()
        self.assertEqual(visit["report_id"], report["id"])
        by_visit = self.client.get(
            "/api/v1/reports", params={"visit_id": visit_id}, headers=self.owner_a
        ).json()["items"]
        self.assertEqual([r["id"] for r in by_visit], [report["id"]])

        self.assert_error(self.report(visit_id, self.owner_a), 409, "report_exists")

    def test_editing_one_section_keeps_the_others(self) -> None:
        report = self.report(self.visit(self.owner_a), self.owner_a).json()
        edited = self.client.put(
            f"/api/v1/reports/{report['id']}/sections/conclusioni",
            json={"content": "Riposo e idratazione."},
            headers=self.owner_a,
        )
        self.assertEqual(edited.status_code, 200, edited.text)
        stored = self.client.get(f"/api/v1/reports/{report['id']}", headers=self.owner_a).json()
        self.assertEqual(
            [s["content"] for s in stored["sections"]], ["Febbre.", "Riposo e idratazione."]
        )
        self.assert_error(
            self.client.put(
                f"/api/v1/reports/{report['id']}/sections/missing",
                json={"content": "x"},
                headers=self.owner_a,
            ),
            404,
            "not_found",
        )

    def test_reports_are_private_to_their_owner(self) -> None:
        visit_id = self.visit(self.owner_a)
        report = self.report(visit_id, self.owner_a).json()
        self.assert_error(
            self.client.get(f"/api/v1/reports/{report['id']}", headers=self.owner_b), 404, "not_found"
        )
        self.assert_error(
            self.client.put(
                f"/api/v1/reports/{report['id']}/sections/anamnesi",
                json={"content": "x"},
                headers=self.owner_b,
            ),
            404,
            "not_found",
        )
        self.assert_error(self.report(visit_id, self.owner_b), 404, "not_found")
        self.assertEqual(self.client.get("/api/v1/reports", headers=self.owner_b).json()["items"], [])
