"""Clinical data stored on the server: doctor profile, settings, templates,
patients, visits and reports. Every row belongs to one account (the owner);
the /api/v1 routes only ever read and write rows of the signed-in owner."""

from datetime import datetime
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, String, Text, Uuid, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

if __package__:
    from .persistence import Base
else:
    from persistence import Base


class _Timestamps:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


def _owner_column() -> Mapped[UUID]:
    return mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )


class DoctorProfile(_Timestamps, Base):
    """The signed-in user as a doctor: one profile per user."""

    __tablename__ = "doctor_profiles"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    account_id: Mapped[UUID] = _owner_column()
    name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    surname: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    specialty: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    initials: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)


class AppConfig(_Timestamps, Base):
    """Per-doctor app settings (greeting, patient identifier, consent...)."""

    __tablename__ = "app_configs"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    account_id: Mapped[UUID] = _owner_column()
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)


class Template(_Timestamps, Base):
    """A custom report template. Built-in templates live in the web app."""

    __tablename__ = "templates"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    account_id: Mapped[UUID] = _owner_column()
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sections: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
