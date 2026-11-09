from backend.tests.api_helpers import OwnerScopedAPITestCase

SECTIONS = [
    {"id": "anamnesi", "title": "Anamnesi", "description": "Storia clinica", "order": 1},
    {"id": "conclusioni", "title": "Conclusioni", "description": "", "order": 2},
]


class TemplatesAPITest(OwnerScopedAPITestCase):
    def create(self, name: str, headers: dict[str, str]) -> dict:
        response = self.client.post(
            "/api/v1/templates", json={"name": name, "sections": SECTIONS}, headers=headers
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_create_get_and_isolation(self) -> None:
        created = self.create("Cardiologia", self.owner_a)
        self.assertEqual(created["sections"][0]["title"], "Anamnesi")

        fetched = self.client.get(f"/api/v1/templates/{created['id']}", headers=self.owner_a)
        self.assertEqual(fetched.json(), created)
        self.assert_error(
            self.client.get(f"/api/v1/templates/{created['id']}", headers=self.owner_b),
            404,
            "not_found",
        )
        self.assertEqual(
            self.client.get("/api/v1/templates", headers=self.owner_b).json()["items"], []
        )

    def test_list_is_paginated_in_creation_order(self) -> None:
        names = [f"T{i}" for i in range(5)]
        for name in names:
            self.create(name, self.owner_a)

        seen, cursor = [], None
        while True:
            params = {"limit": 2, **({"cursor": cursor} if cursor else {})}
            page = self.client.get("/api/v1/templates", params=params, headers=self.owner_a).json()
            seen += [item["name"] for item in page["items"]]
            cursor = page["next_cursor"]
            if not cursor:
                break
        self.assertEqual(seen, names)

    def test_template_needs_a_name_and_sections(self) -> None:
        response = self.client.post(
            "/api/v1/templates", json={"name": "", "sections": []}, headers=self.owner_a
        )
        self.assertEqual(response.status_code, 422)
