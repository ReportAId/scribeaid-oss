"""``/api/v1/visits``: the owner's visits. A visit's report id comes from the
report that points to it (see ``/api/v1/reports``)."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

if __package__:
    from .api_pagination import Page, PageRequest, get_page_request
    from .api_session import OwnerSession, owned, owner_session, paginate
    from .clinical import Patient, Visit
else:
    from api_pagination import Page, PageRequest, get_page_request
    from api_session import OwnerSession, owned, owner_session, paginate
    from clinical import Patient, Visit

router = APIRouter()

TemplateId = Field(min_length=1, max_length=64)


class VisitCreate(BaseModel):
    patient_id: UUID
    template_id: str = TemplateId


class VisitUpdate(BaseModel):
    template_id: Optional[str] = Field(default=None, min_length=1, max_length=64)
    notes: Optional[str] = Field(default=None, max_length=100_000)
    recording_url: Optional[str] = Field(default=None, max_length=2_048)
    transcription: Optional[str] = Field(default=None, max_length=1_000_000)


class VisitResponse(BaseModel):
    id: UUID
    patient_id: UUID
    doctor_id: Optional[UUID] = None
    template_id: str
    report_id: Optional[UUID] = None
    notes: Optional[str] = None
    recording_url: Optional[str] = None
    transcription: Optional[str] = None
    created_at: datetime
    updated_at: datetime


def _response(visit: Visit) -> VisitResponse:
    response = VisitResponse.model_validate(visit, from_attributes=True)
    response.report_id = visit.report.id if visit.report else None
    return response


@router.get("/visits", response_model=Page[VisitResponse])
def list_visits(
    patient_id: Optional[UUID] = None,
    doctor_id: Optional[UUID] = None,
    page: PageRequest = Depends(get_page_request),
    owner: OwnerSession = Depends(owner_session),
) -> Page[VisitResponse]:
    query = select(Visit).options(selectinload(Visit.report))
    if patient_id:
        query = query.where(Visit.patient_id == patient_id)
    if doctor_id:
        query = query.where(Visit.doctor_id == doctor_id)
    result = paginate(owner, query, Visit, page)
    return Page[VisitResponse](
        items=[_response(row) for row in result.items], next_cursor=result.next_cursor
    )


@router.get("/visits/{visit_id}", response_model=VisitResponse)
def get_visit(visit_id: UUID, owner: OwnerSession = Depends(owner_session)) -> VisitResponse:
    return _response(owned(owner, Visit, visit_id, "Visit"))


@router.post("/visits", response_model=VisitResponse, status_code=status.HTTP_201_CREATED)
def create_visit(body: VisitCreate, owner: OwnerSession = Depends(owner_session)) -> VisitResponse:
    owned(owner, Patient, body.patient_id, "Patient")
    visit = Visit(
        account_id=owner.account_id,
        patient_id=body.patient_id,
        doctor_id=owner.user_id,
        template_id=body.template_id,
    )
    owner.session.add(visit)
    owner.session.flush()
    owner.session.refresh(visit)
    return _response(visit)


@router.patch("/visits/{visit_id}", response_model=VisitResponse)
def update_visit(
    visit_id: UUID, body: VisitUpdate, owner: OwnerSession = Depends(owner_session)
) -> VisitResponse:
    """Change the template, notes, recording URL or transcription."""
    visit = owned(owner, Visit, visit_id, "Visit")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(visit, field, value)
    owner.session.flush()
    owner.session.refresh(visit)
    return _response(visit)
