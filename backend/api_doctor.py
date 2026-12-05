"""``/api/v1/doctor`` and ``/api/v1/config``: the signed-in doctor's profile and
app settings. Both always refer to the current user, so they have no id."""

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field

if __package__:
    from .api_session import OwnerSession, not_found, owner_session
    from .clinical import AppConfig, DoctorProfile
else:
    from api_session import OwnerSession, not_found, owner_session
    from clinical import AppConfig, DoctorProfile

router = APIRouter()


class DoctorUpdate(BaseModel):
    name: str = Field(default="", max_length=255)
    surname: str = Field(default="", max_length=255)
    specialty: str = Field(default="", max_length=255)
    initials: Optional[str] = Field(default=None, max_length=16)


class DoctorResponse(DoctorUpdate):
    id: UUID
    email: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ConfigBody(BaseModel):
    data: dict[str, Any]


def _doctor_response(owner: OwnerSession, profile: DoctorProfile) -> DoctorResponse:
    return DoctorResponse(
        id=profile.user_id,
        email=owner.identity.email,
        name=profile.name,
        surname=profile.surname,
        specialty=profile.specialty,
        initials=profile.initials,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


def _profile(owner: OwnerSession) -> Optional[DoctorProfile]:
    return owner.session.get(DoctorProfile, owner.user_id)


@router.get("/doctor", response_model=DoctorResponse)
def get_doctor(owner: OwnerSession = Depends(owner_session)) -> DoctorResponse:
    profile = _profile(owner)
    if profile is None:
        raise not_found("Doctor profile")
    return _doctor_response(owner, profile)


@router.put("/doctor", response_model=DoctorResponse)
def put_doctor(
    body: DoctorUpdate, owner: OwnerSession = Depends(owner_session)
) -> DoctorResponse:
    profile = _profile(owner)
    if profile is None:
        profile = DoctorProfile(user_id=owner.user_id, account_id=owner.account_id)
        owner.session.add(profile)
    for field, value in body.model_dump().items():
        setattr(profile, field, value)
    owner.session.flush()
    owner.session.refresh(profile)
    return _doctor_response(owner, profile)


@router.get("/config", response_model=ConfigBody)
def get_config(owner: OwnerSession = Depends(owner_session)) -> ConfigBody:
    config = owner.session.get(AppConfig, owner.user_id)
    if config is None:
        raise not_found("App config")
    return ConfigBody(data=config.data)


@router.put("/config", response_model=ConfigBody)
def put_config(body: ConfigBody, owner: OwnerSession = Depends(owner_session)) -> ConfigBody:
    config = owner.session.get(AppConfig, owner.user_id)
    if config is None:
        config = AppConfig(user_id=owner.user_id, account_id=owner.account_id)
        owner.session.add(config)
    config.data = body.data
    owner.session.flush()
    return ConfigBody(data=config.data)


@router.delete("/config", status_code=status.HTTP_204_NO_CONTENT)
def delete_config(owner: OwnerSession = Depends(owner_session)) -> Response:
    config = owner.session.get(AppConfig, owner.user_id)
    if config is not None:
        owner.session.delete(config)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
