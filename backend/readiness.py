import logging
from threading import Lock
from typing import Callable, Dict


ReadinessCheck = Callable[[], bool]

logger = logging.getLogger("reportaid_backend.readiness")


class ReadinessRegistry:
    """Registry for dependencies that must be available before serving traffic."""

    def __init__(self) -> None:
        self._checks: Dict[str, ReadinessCheck] = {}
        self._lock = Lock()

    def register(self, name: str, check: ReadinessCheck) -> None:
        if not name:
            raise ValueError("Readiness check name cannot be empty")
        with self._lock:
            self._checks[name] = check

    def unregister(self, name: str) -> None:
        with self._lock:
            self._checks.pop(name, None)

    def evaluate(self) -> Dict[str, str]:
        with self._lock:
            checks = dict(self._checks)

        results: Dict[str, str] = {}
        for name, check in checks.items():
            try:
                is_ready = bool(check())
            except Exception:
                logger.warning("Readiness check failed: %s", name)
                is_ready = False
            results[name] = "ready" if is_ready else "not_ready"
        return results


readiness_registry = ReadinessRegistry()
