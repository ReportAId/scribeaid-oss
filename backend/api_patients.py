"""``/api/v1/patients``: the owner's patients.

Lookups by email or fiscal code go through ``POST /patients/search`` so that
patient identifiers travel in the body, never in URLs, which access logs of the
backend and of every proxy record."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select

if __package__:
    from .api_pagination import Page, PageRequest, get_page_request
    from .api_session import OwnerSession, owned, owner_session, paginate
    from .clinical import Patient
else:
    from api_pagination import Page, PageRequest, get_page_request
    from api_session import OwnerSession, owned, owner_session, paginate
    from clinical import Patient

router = APIRouter()


class PatientCreate(BaseModel):
    email: str = Field(default="", max_length=320)
    fiscal_code: Optional[str] = Field(default=None, max_length=32)
    name: str = Field(default="", max_length=255)
    surname: str = Field(default="", max_length=255)
    sex: str = Field(default="", max_length=16)
    birth_date: str = Field(default="", max_length=32)
    birth_place: str = Field(default="", max_length=255)

    @model_validator(mode="after")
    def normalize_identifiers(self) -> "PatientCreate":
        self.email = self.email.strip()
        self.fiscal_code = (self.fiscal_code or "").strip().upper() or None
        if self.fiscal_code and len(self.fiscal_code) > 16:
            raise ValueError("A fiscal code has at most 16 characters")
        if not self.email and not self.fiscal_code:
            raise ValueError("A patient needs an email or a fiscal code")
        return self


class PatientSummaryUpdate(BaseModel):
    summary: Optional[str] = Field(default=None, max_length=20_000)
    pathologies: Optional[list[str]] = Field(default=None, max_length=200)


class PatientResponse(PatientCreate, PatientSummaryUpdate):
    id: UUID
    doctor_id: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime


def _response(patient: Patient) -> PatientResponse:
    return PatientResponse.model_validate(patient, from_attributes=True)


class PatientSearch(BaseModel):
    email: Optional[str] = Field(default=None, max_length=320)
    fiscal_code: Optional[str] = Field(default=None, max_length=32)


class PatientMatches(BaseModel):
    items: list[PatientResponse]


@router.post("/patients/search", response_model=PatientMatches)
def search_patients(
    body: PatientSearch, owner: OwnerSession = Depends(owner_session)
) -> PatientMatches:
    """Exact lookup by email and/or fiscal code (both trimmed; codes upper-cased)."""
    email = (body.email or "").strip()
    fiscal_code = (body.fiscal_code or "").strip().upper()
    if not email and not fiscal_code:
        return PatientMatches(items=[])
    query = select(Patient).where(Patient.account_id == owner.account_id)
    if email:
        query = query.where(Patient.email == email)
    if fiscal_code:
        query = query.where(Patient.fiscal_code == fiscal_code)
    rows = owner.session.scalars(query.order_by(Patient.created_at).limit(100)).all()
    return PatientMatches(items=[_response(row) for row in rows])


@router.get("/patients", response_model=Page[PatientResponse])
def list_patients(
    doctor_id: Optional[UUID] = None,
    page: PageRequest = Depends(get_page_request),
    owner: OwnerSession = Depends(owner_session),
) -> Page[PatientResponse]:
    query = select(Patient)
    if doctor_id:
        query = query.where(Patient.doctor_id == doctor_id)
    result = paginate(owner, query, Patient, page)
    return Page[PatientResponse](
        items=[_response(row) for row in result.items], next_cursor=result.next_cursor
    )


@router.get("/patients/{patient_id}", response_model=PatientResponse)
def get_patient(patient_id: UUID, owner: OwnerSession = Depends(owner_session)) -> PatientResponse:
    return _response(owned(owner, Patient, patient_id, "Patient"))


@router.post("/patients", response_model=PatientResponse, status_code=status.HTTP_201_CREATED)
def create_patient(
    body: PatientCreate, owner: OwnerSession = Depends(owner_session)
) -> PatientResponse:
    patient = Patient(account_id=owner.account_id, doctor_id=owner.user_id, **body.model_dump())
    owner.session.add(patient)
    owner.session.flush()
    owner.session.refresh(patient)
    return _response(patient)


@router.patch("/patients/{patient_id}", response_model=PatientResponse)
def update_patient_summary(
    patient_id: UUID,
    body: PatientSummaryUpdate,
    owner: OwnerSession = Depends(owner_session),
) -> PatientResponse:
    """Update the summary and pathologies the app regenerates after each report."""
    patient = owned(owner, Patient, patient_id, "Patient")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(patient, field, value)
    owner.session.flush()
    owner.session.refresh(patient)
    return _response(patient)
