"""Server-backed data API (``/api/v1``). Every route here is owner-scoped."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

if __package__:
    from .api_contracts import API_V1_PREFIX, APIErrorResponse
    from .identity import CurrentIdentity, get_current_identity
else:
    from api_contracts import API_V1_PREFIX, APIErrorResponse
    from identity import CurrentIdentity, get_current_identity


def require_current_identity(
    identity: Optional[CurrentIdentity] = Depends(get_current_identity),
) -> CurrentIdentity:
    """Resolve the signed-in owner; the data API is unavailable without one."""
    if identity is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The data API requires AUTH_MODE=trusted_proxy",
        )
    return identity


router = APIRouter(
    prefix=API_V1_PREFIX,
    tags=["v1"],
    responses={
        401: {"model": APIErrorResponse},
        503: {"model": APIErrorResponse},
    },
)


class MeResponse(BaseModel):
    account_id: UUID
    user_id: UUID
    email: Optional[str] = None
    display_name: Optional[str] = None


@router.get("/me", response_model=MeResponse)
def get_me(identity: CurrentIdentity = Depends(require_current_identity)) -> MeResponse:
    return MeResponse(
        account_id=identity.account_id,
        user_id=identity.user_id,
        email=identity.email,
        display_name=identity.display_name,
    )
