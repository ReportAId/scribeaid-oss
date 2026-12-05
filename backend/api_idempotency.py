"""``Idempotency-Key`` semantics for ``/api/v1`` command endpoints.

Command endpoints (anything with side effects that a client may retry, such as generating a
report) take the ``require_idempotency_key`` dependency. The contract each one must honour:

1. Keys are chosen by the client (a UUID per user action), 1-255 printable ASCII characters,
   and are scoped to the owner: two owners can use the same key independently.
2. The server stores ``(owner, key) -> fingerprint, state, result`` for at least 24 hours.
   ``request_fingerprint`` hashes owner, method, path and body.
3. Same key, same fingerprint, finished: replay the stored status code and body; no new work.
4. Same key, same fingerprint, still running: ``409 request_in_progress``. Retry later.
5. Same key, different fingerprint: ``422 idempotency_key_reused``. Never execute.

Storage of command state arrives with the first command endpoint (B06a).
"""

import hashlib
import re
from typing import Annotated, Optional
from uuid import UUID

from fastapi import Header

if __package__:
    from .api_contracts import APIException
else:
    from api_contracts import APIException

_KEY_PATTERN = re.compile(r"^[\x21-\x7e]{1,255}$")


def require_idempotency_key(
    key: Annotated[Optional[str], Header(alias="Idempotency-Key")] = None,
) -> str:
    if key is None or not _KEY_PATTERN.fullmatch(key):
        raise APIException(
            400,
            "idempotency_key_required",
            "Command endpoints require an Idempotency-Key header (1-255 printable characters)",
        )
    return key


def request_fingerprint(owner_id: UUID, method: str, path: str, body: bytes) -> str:
    digest = hashlib.sha256()
    for part in (str(owner_id).encode(), method.upper().encode(), path.encode(), body):
        digest.update(len(part).to_bytes(8, "big"))
        digest.update(part)
    return digest.hexdigest()


def key_reused_error() -> APIException:
    return APIException(
        422, "idempotency_key_reused", "Idempotency-Key was already used for a different request"
    )


def in_progress_error() -> APIException:
    return APIException(
        409, "request_in_progress", "A request with this Idempotency-Key is still running"
    )
