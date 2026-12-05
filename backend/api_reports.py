"""``/api/v1/reports``: the owner's reports, at most one per visit."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select

if __package__:
    from .api_contracts import APIException
    from .api_pagination import Page, PageRequest, get_page_request
    from .api_session import OwnerSession, not_found, owned, owner_session, paginate
    from .clinical import Report, Visit
else:
    from api_contracts import APIException
    from api_pagination import Page, PageRequest, get_page_request
    from api_session import OwnerSession, not_found, owned, owner_session, paginate
    from clinical import Report, Visit

router = APIRouter()


class ReportSection(BaseModel):
    id: str = Field(min_length=1, max_length=255)
    title: str = Field(default="", max_length=255)
    description: str = Field(default="", max_length=10_000)
    content: str = Field(default="", max_length=200_000)
    order: Optional[int] = None


class ReportCreate(BaseModel):
    visit_id: UUID
    template_id: str = Field(min_length=1, max_length=64)
    content: str = Field(default="", max_length=500_000)
    sections: list[ReportSection] = Field(max_length=50)


class SectionUpdate(BaseModel):
    content: str = Field(max_length=200_000)


class ReportResponse(ReportCreate):
    id: UUID
    created_at: datetime
    updated_at: datetime


def _response(report: Report) -> ReportResponse:
    return ReportResponse.model_validate(report, from_attributes=True)


@router.get("/reports", response_model=Page[ReportResponse])
def list_reports(
    visit_id: Optional[UUID] = None,
    page: PageRequest = Depends(get_page_request),
    owner: OwnerSession = Depends(owner_session),
) -> Page[ReportResponse]:
    query = select(Report)
    if visit_id:
        query = query.where(Report.visit_id == visit_id)
    result = paginate(owner, query, Report, page)
    return Page[ReportResponse](
        items=[_response(row) for row in result.items], next_cursor=result.next_cursor
    )


@router.get("/reports/{report_id}", response_model=ReportResponse)
def get_report(report_id: UUID, owner: OwnerSession = Depends(owner_session)) -> ReportResponse:
    return _response(owned(owner, Report, report_id, "Report"))


@router.post("/reports", response_model=ReportResponse, status_code=status.HTTP_201_CREATED)
def create_report(
    body: ReportCreate, owner: OwnerSession = Depends(owner_session)
) -> ReportResponse:
    visit = owned(owner, Visit, body.visit_id, "Visit")
    if visit.report is not None:
        raise APIException(
            status.HTTP_409_CONFLICT, "report_exists", "This visit already has a report"
        )
    report = Report(
        account_id=owner.account_id,
        visit_id=visit.id,
        template_id=body.template_id,
        content=body.content,
        sections=[section.model_dump() for section in body.sections],
    )
    owner.session.add(report)
    owner.session.flush()
    owner.session.refresh(report)
    return _response(report)


@router.put("/reports/{report_id}/sections/{section_id}", response_model=ReportResponse)
def update_section(
    report_id: UUID,
    section_id: str,
    body: SectionUpdate,
    owner: OwnerSession = Depends(owner_session),
) -> ReportResponse:
    """Replace one section's text, as the doctor edits the report."""
    report = owned(owner, Report, report_id, "Report")
    sections = [dict(section) for section in report.sections]
    for section in sections:
        if section.get("id") == section_id:
            section["content"] = body.content
            break
    else:
        raise not_found("Report section")
    report.sections = sections  # a new list, so SQLAlchemy sees the JSONB change
    owner.session.flush()
    owner.session.refresh(report)
    return _response(report)
