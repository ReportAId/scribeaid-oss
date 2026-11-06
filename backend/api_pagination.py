"""Cursor pagination contract for ``/api/v1`` list endpoints.

List endpoints return ``Page[T]`` and accept ``?limit=&cursor=``. Cursors are opaque to clients:
they encode the sort key of the last item returned (keyset pagination), so pages stay stable
while rows are inserted. Endpoints fetch ``limit + 1`` rows and call ``build_page``.
"""

import base64
import binascii
import json
from typing import Annotated, Any, Callable, Generic, Optional, Sequence, TypeVar

from fastapi import HTTPException, Query, status
from pydantic import BaseModel

DEFAULT_PAGE_SIZE = 25
MAX_PAGE_SIZE = 100

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    next_cursor: Optional[str] = None


class PageRequest(BaseModel):
    limit: int
    after: Optional[dict[str, Any]] = None


def encode_cursor(position: dict[str, Any]) -> str:
    raw = json.dumps(position, separators=(",", ":"), sort_keys=True).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str) -> dict[str, Any]:
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        position = json.loads(base64.urlsafe_b64decode(padded.encode()))
    except (binascii.Error, ValueError, UnicodeDecodeError):
        position = None
    if not isinstance(position, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid pagination cursor"
        )
    return position


def get_page_request(
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
    cursor: Annotated[Optional[str], Query(min_length=1, max_length=2048)] = None,
) -> PageRequest:
    return PageRequest(limit=limit, after=decode_cursor(cursor) if cursor else None)


def build_page(
    rows: Sequence[T],
    request: PageRequest,
    position_of: Callable[[T], dict[str, Any]],
) -> Page[T]:
    """Build a page from up to ``limit + 1`` rows fetched in sort order."""
    items = list(rows[: request.limit])
    has_more = len(rows) > request.limit
    next_cursor = encode_cursor(position_of(items[-1])) if has_more and items else None
    return Page[T](items=items, next_cursor=next_cursor)
