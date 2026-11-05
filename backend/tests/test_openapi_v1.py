"""Snapshot of the public ``/api/v1`` contract.

A failing test means the data API changed shape. If the change is intended, regenerate with
``UPDATE_SNAPSHOTS=1 uv run pytest tests/test_openapi_v1.py`` and commit the snapshot, so the
contract change is visible in review.
"""

import json
import os
import unittest
from pathlib import Path
from typing import Any

from backend.main import app

SNAPSHOT = Path(__file__).parent / "snapshots" / "openapi_v1.json"


def _referenced_schemas(node: Any, schemas: dict[str, Any], found: set[str]) -> None:
    if isinstance(node, dict):
        ref = node.get("$ref", "")
        if ref.startswith("#/components/schemas/"):
            name = ref.rsplit("/", 1)[-1]
            if name not in found:
                found.add(name)
                _referenced_schemas(schemas[name], schemas, found)
        for value in node.values():
            _referenced_schemas(value, schemas, found)
    elif isinstance(node, list):
        for value in node:
            _referenced_schemas(value, schemas, found)


def v1_contract() -> dict[str, Any]:
    spec = app.openapi()
    paths = {p: ops for p, ops in spec["paths"].items() if p.startswith("/api/v1")}
    schemas = spec.get("components", {}).get("schemas", {})
    found: set[str] = set()
    _referenced_schemas(paths, schemas, found)
    return {"paths": paths, "schemas": {name: schemas[name] for name in sorted(found)}}


class OpenAPIV1SnapshotTest(unittest.TestCase):
    def test_v1_contract_matches_snapshot(self) -> None:
        current = json.dumps(v1_contract(), indent=2, sort_keys=True) + "\n"
        if os.getenv("UPDATE_SNAPSHOTS") == "1":
            SNAPSHOT.write_text(current)
        self.assertTrue(SNAPSHOT.exists(), "Run with UPDATE_SNAPSHOTS=1 to create it")
        self.assertEqual(current, SNAPSHOT.read_text(), "The /api/v1 contract changed")
