import unittest
from typing import Any

from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

from backend.api_contracts import install_api_error_handlers
from backend.api_pagination import (
    Page,
    PageRequest,
    build_page,
    decode_cursor,
    encode_cursor,
    get_page_request,
)

ROWS = [{"id": n} for n in range(1, 8)]


def _numbers_app() -> FastAPI:
    test_app = FastAPI()
    install_api_error_handlers(test_app)
    router = APIRouter(prefix="/api/v1")

    @router.get("/numbers", response_model=Page[dict[str, int]])
    def list_numbers(page: PageRequest = Depends(get_page_request)) -> Any:
        start = page.after["id"] if page.after else 0
        rows = [row for row in ROWS if row["id"] > start][: page.limit + 1]
        return build_page(rows, page, lambda row: {"id": row["id"]})

    test_app.include_router(router)
    return test_app


class PaginationTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(_numbers_app())

    def test_walks_every_row_exactly_once(self) -> None:
        seen: list[int] = []
        cursor = None
        while True:
            params: dict[str, Any] = {"limit": 3}
            if cursor:
                params["cursor"] = cursor
            body = self.client.get("/api/v1/numbers", params=params).json()
            seen += [item["id"] for item in body["items"]]
            cursor = body["next_cursor"]
            if cursor is None:
                break

        self.assertEqual(seen, [row["id"] for row in ROWS])

    def test_last_full_page_has_no_cursor(self) -> None:
        body = self.client.get("/api/v1/numbers", params={"limit": 7}).json()

        self.assertEqual(len(body["items"]), 7)
        self.assertIsNone(body["next_cursor"])

    def test_invalid_cursor_and_limit_use_the_error_envelope(self) -> None:
        bad_cursor = self.client.get("/api/v1/numbers", params={"cursor": "%%%"})
        too_big = self.client.get("/api/v1/numbers", params={"limit": 101})

        self.assertEqual(bad_cursor.status_code, 400)
        self.assertEqual(bad_cursor.json()["error"]["code"], "bad_request")
        self.assertEqual(too_big.status_code, 422)
        self.assertEqual(too_big.json()["error"]["code"], "validation_error")

    def test_cursor_round_trip_and_rejects_non_objects(self) -> None:
        position = {"created_at": "2026-11-05T10:00:00Z", "id": "abc"}

        self.assertEqual(decode_cursor(encode_cursor(position)), position)
        with self.assertRaises(Exception):
            decode_cursor(encode_cursor([1, 2]))  # type: ignore[arg-type]
