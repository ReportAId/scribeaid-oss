"""Shared plumbing for the owner-scoped clinical routes of ``/api/v1``."""

from dataclasses import dataclass
from datetime import datetime
from typing import Iterator, Optional, TypeVar
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import Select, and_, or_
from sqlalchemy.orm import Session

if __package__:
    from .api_contracts import APIException
    from .api_pagination import Page, PageRequest, build_page
    from .identity import CurrentIdentity, get_current_identity
    from .persistence import Database
else:
    from api_contracts import APIException
    from api_pagination import Page, PageRequest, build_page
    from identity import CurrentIdentity, get_current_identity
    from persistence import Database

T = TypeVar("T")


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


@dataclass(frozen=True)
class OwnerSession:
    """A transaction on behalf of the signed-in user and their account."""

    identity: CurrentIdentity
    session: Session

    @property
    def account_id(self) -> UUID:
        return self.identity.account_id

    @property
    def user_id(self) -> UUID:
        return self.identity.user_id


def owner_session(
    request: Request, identity: CurrentIdentity = Depends(require_current_identity)
) -> Iterator[OwnerSession]:
    """One transaction per request, committed when the route returns."""
    database: Optional[Database] = request.app.state.persistence.database
    if database is None:
        raise APIException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "storage_unavailable",
            "The data API requires STORAGE_MODE=postgres",
        )
    with database.sessions_for(identity.owner).session() as scoped:
        yield OwnerSession(identity=identity, session=scoped.session)


def not_found(kind: str) -> APIException:
    return APIException(status.HTTP_404_NOT_FOUND, "not_found", f"{kind} not found")


def owned(owner: OwnerSession, model: type[T], row_id: UUID, kind: str) -> T:
    """Load a row of the owner's account, or 404 (also for other owners' rows)."""
    row = owner.session.get(model, row_id)
    if row is None or getattr(row, "account_id") != owner.account_id:
        raise not_found(kind)
    return row


def paginate(owner: OwnerSession, query: Select, model, page: PageRequest) -> Page:
    """Keyset pagination on (created_at, id), oldest first."""
    query = query.where(model.account_id == owner.account_id)
    if page.after:
        try:
            created_at = datetime.fromisoformat(page.after["created_at"])
            row_id = UUID(page.after["id"])
        except (KeyError, TypeError, ValueError):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid pagination cursor")
        query = query.where(
            or_(
                model.created_at > created_at,
                and_(model.created_at == created_at, model.id > row_id),
            )
        )
    rows = owner.session.scalars(
        query.order_by(model.created_at, model.id).limit(page.limit + 1)
    ).all()
    return build_page(
        rows,
        page,
        lambda row: {"created_at": row.created_at.isoformat(), "id": str(row.id)},
    )
