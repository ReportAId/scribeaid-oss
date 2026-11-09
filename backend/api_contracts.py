"""Shared protocol conventions for the server-backed data API under ``/api/v1``.

Every error returned by a ``/api/v1`` route uses one envelope::

    {"error": {"code": "not_found", "message": "...", "details": [...]}}

Legacy routes outside ``/api/v1`` keep FastAPI's default ``{"detail": ...}`` shape.
"""

from typing import Any, Mapping, Optional

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exception_handlers import (
    http_exception_handler,
    request_validation_exception_handler,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

API_V1_PREFIX = "/api/v1"

ERROR_CODES = {
    400: "bad_request",
    401: "unauthenticated",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    422: "validation_error",
    503: "unavailable",
}


class APIException(Exception):
    """An ``/api/v1`` error with a specific code, e.g. ``idempotency_key_reused``."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class ValidationIssue(BaseModel):
    field: str
    message: str
    type: Optional[str] = None


class APIError(BaseModel):
    code: str
    message: str
    details: Optional[list[ValidationIssue]] = None


class APIErrorResponse(BaseModel):
    error: APIError


def _is_api_v1(request: Request) -> bool:
    path = request.url.path.removeprefix(request.scope.get("root_path", ""))
    return path == API_V1_PREFIX or path.startswith(API_V1_PREFIX + "/")


def _error_response(
    status_code: int,
    message: str,
    details: Optional[list[ValidationIssue]] = None,
    headers: Optional[Mapping[str, str]] = None,
    code: Optional[str] = None,
) -> JSONResponse:
    body = APIErrorResponse(
        error=APIError(
            code=code or ERROR_CODES.get(status_code, "error"),
            message=message,
            details=details,
        )
    )
    return JSONResponse(
        status_code=status_code,
        content=jsonable_encoder(body, exclude_none=True),
        headers=headers,
    )


async def _handle_http_exception(request: Request, exc: Exception) -> Any:
    assert isinstance(exc, StarletteHTTPException)
    if not _is_api_v1(request):
        return await http_exception_handler(request, exc)
    message = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return _error_response(exc.status_code, message, headers=exc.headers)


async def _handle_validation_error(request: Request, exc: Exception) -> Any:
    assert isinstance(exc, RequestValidationError)
    if not _is_api_v1(request):
        return await request_validation_exception_handler(request, exc)
    # Report where and why validation failed, never the submitted value: it may be clinical.
    details = [
        ValidationIssue(
            field=".".join(str(part) for part in error.get("loc", ())),
            message=str(error.get("msg", "Invalid value")),
            type=error.get("type"),
        )
        for error in exc.errors()
    ]
    return _error_response(422, "Request validation failed", details)


async def _handle_api_exception(request: Request, exc: Exception) -> Any:
    assert isinstance(exc, APIException)
    return _error_response(exc.status_code, exc.message, code=exc.code)


def install_api_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(APIException, _handle_api_exception)
    app.add_exception_handler(StarletteHTTPException, _handle_http_exception)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
