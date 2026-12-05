"""Every variable the backend reads reaches the Compose container and is documented."""

import re
from pathlib import Path

import pytest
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


def _compose_variables(compose_file: str) -> set:
    compose = yaml.safe_load((ROOT / compose_file).read_text())
    return set(compose["services"]["scribeaid-backend"]["environment"])


def _documented_variables(env_file: str = ".env.example") -> set:
    text = (ROOT / env_file).read_text()
    return set(re.findall(r"^#?\s*([A-Z][A-Z0-9_]+)=", text, re.MULTILINE))


def test_scan_finds_backend_variables():
    assert {"OPENAI_BASE_URL", "AUTH_MODE", "DATABASE_POOL_SIZE"} <= _backend_variables()


@pytest.mark.parametrize("compose_file", ["docker-compose.yml", "docker-compose.prod.yml"])
def test_compose_passes_every_backend_variable(compose_file):
    assert _backend_variables() - _compose_variables(compose_file) == set()


def test_env_example_documents_every_backend_variable():
    assert _backend_variables() - _documented_variables() == set()


def test_production_env_example_documents_every_compose_variable():
    used = set(re.findall(r"\$\{([A-Z][A-Z0-9_]+)", (ROOT / "docker-compose.prod.yml").read_text()))
    assert used - _documented_variables(".env.production.example") == set()
