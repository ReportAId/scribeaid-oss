"""``/api/v1/templates``: the owner's custom report templates. Built-in templates
ship with the web app and are not stored here."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select

if __package__:
    from .api_pagination import Page, PageRequest, get_page_request
    from .api_session import OwnerSession, owned, owner_session, paginate
    from .clinical import Template
else:
    from api_pagination import Page, PageRequest, get_page_request
    from api_session import OwnerSession, owned, owner_session, paginate
    from clinical import Template

router = APIRouter()


class TemplateSection(BaseModel):
    id: str = Field(min_length=1, max_length=255)
    title: str = Field(max_length=255)
    description: str = Field(default="", max_length=10_000)
    group: Optional[str] = Field(default=None, max_length=255)
    order: Optional[int] = None


class TemplateCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = Field(default=None, max_length=10_000)
    sections: list[TemplateSection] = Field(min_length=1, max_length=50)


class TemplateResponse(TemplateCreate):
    id: UUID
    created_at: datetime
    updated_at: datetime


def _response(template: Template) -> TemplateResponse:
    return TemplateResponse(
        id=template.id,
        name=template.name,
        description=template.description,
        sections=[TemplateSection(**section) for section in template.sections],
        created_at=template.created_at,
        updated_at=template.updated_at,
    )


@router.get("/templates", response_model=Page[TemplateResponse])
def list_templates(
    page: PageRequest = Depends(get_page_request),
    owner: OwnerSession = Depends(owner_session),
) -> Page[TemplateResponse]:
    result = paginate(owner, select(Template), Template, page)
    return Page[TemplateResponse](
        items=[_response(row) for row in result.items], next_cursor=result.next_cursor
    )


@router.get("/templates/{template_id}", response_model=TemplateResponse)
def get_template(
    template_id: UUID, owner: OwnerSession = Depends(owner_session)
) -> TemplateResponse:
    return _response(owned(owner, Template, template_id, "Template"))


@router.post(
    "/templates", response_model=TemplateResponse, status_code=status.HTTP_201_CREATED
)
def create_template(
    body: TemplateCreate, owner: OwnerSession = Depends(owner_session)
) -> TemplateResponse:
    template = Template(
        account_id=owner.account_id,
        name=body.name,
        description=body.description,
        sections=[section.model_dump() for section in body.sections],
    )
    owner.session.add(template)
    owner.session.flush()
    owner.session.refresh(template)
    return _response(template)
