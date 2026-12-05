"""Server-backed data API (``/api/v1``). Every route here is owner-scoped."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

if __package__:
    from .api_contracts import API_V1_PREFIX, APIErrorResponse
    from .api_account import router as account_router
    from .api_doctor import router as doctor_router
    from .api_patients import router as patients_router
    from .api_reports import router as reports_router
    from .api_templates import router as templates_router
    from .api_visits import router as visits_router
    from .api_session import require_current_identity
    from .identity import CurrentIdentity
else:
    from api_contracts import API_V1_PREFIX, APIErrorResponse
    from api_account import router as account_router
    from api_doctor import router as doctor_router
    from api_patients import router as patients_router
    from api_reports import router as reports_router
    from api_templates import router as templates_router
    from api_visits import router as visits_router
    from api_session import require_current_identity
    from identity import CurrentIdentity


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


# Clinical data, one module per resource.
router.include_router(doctor_router)
router.include_router(templates_router)
router.include_router(patients_router)
router.include_router(visits_router)
router.include_router(reports_router)
router.include_router(account_router)
