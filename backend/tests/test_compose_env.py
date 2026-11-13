"""Every variable the backend reads reaches the Compose container and is documented."""

import re
from pathlib import Path

import yaml

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent

# os.getenv("X"), values.get("X"), _positive_int(values, "X", ...)
_READ = re.compile(r'(?:getenv\(|\.get\(|\(\s*values,\s*)\s*"([A-Z][A-Z0-9_]+)"')


def _backend_variables() -> set:
    names = set()
    for module in BACKEND.glob("*.py"):
        if not module.name.startswith("test_"):
            names.update(_READ.findall(module.read_text()))
    return names


def _compose_variables() -> set:
    compose = yaml.safe_load((ROOT / "docker-compose.yml").read_text())
    return set(compose["services"]["scribeaid-backend"]["environment"])


def _documented_variables() -> set:
    text = (ROOT / ".env.example").read_text()
    return set(re.findall(r"^#?\s*([A-Z][A-Z0-9_]+)=", text, re.MULTILINE))


def test_scan_finds_backend_variables():
    assert {"OPENAI_BASE_URL", "AUTH_MODE", "DATABASE_POOL_SIZE"} <= _backend_variables()


def test_compose_passes_every_backend_variable():
    assert _backend_variables() - _compose_variables() == set()


def test_env_example_documents_every_backend_variable():
    assert _backend_variables() - _documented_variables() == set()
