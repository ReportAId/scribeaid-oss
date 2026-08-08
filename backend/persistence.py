import os
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from enum import Enum
from typing import Callable, Iterator, Mapping, Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    DateTime,
    Engine,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
    create_engine,
    func,
    text,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    relationship,
    sessionmaker,
)

if __package__:
    from .readiness import ReadinessRegistry
else:
    from readiness import ReadinessRegistry


class StorageMode(str, Enum):
    LOCAL = "local"
    POSTGRES = "postgres"


@dataclass(frozen=True)
class StorageSettings:
    mode: StorageMode = StorageMode.LOCAL
    database_url: Optional[str] = None
    pool_size: int = 5
    max_overflow: int = 10
    pool_timeout_seconds: int = 30
    connect_timeout_seconds: int = 5

    @classmethod
    def from_env(
        cls, environ: Optional[Mapping[str, str]] = None
    ) -> "StorageSettings":
        values = os.environ if environ is None else environ
        raw_mode = values.get("STORAGE_MODE", StorageMode.LOCAL.value).strip().lower()
        try:
            mode = StorageMode(raw_mode)
        except ValueError as error:
            supported = ", ".join(item.value for item in StorageMode)
            raise ValueError(
                f"Unsupported STORAGE_MODE {raw_mode!r}; expected one of: {supported}"
            ) from error

        settings = cls(
            mode=mode,
            database_url=values.get("DATABASE_URL") or None,
            pool_size=_positive_int(values, "DATABASE_POOL_SIZE", 5),
            max_overflow=_non_negative_int(
                values, "DATABASE_MAX_OVERFLOW", 10
            ),
            pool_timeout_seconds=_positive_int(
                values, "DATABASE_POOL_TIMEOUT_SECONDS", 30
            ),
            connect_timeout_seconds=_positive_int(
                values, "DATABASE_CONNECT_TIMEOUT_SECONDS", 5
            ),
        )
        settings.validate()
        return settings

    def validate(self) -> None:
        if self.mode is StorageMode.POSTGRES and not self.database_url:
            raise ValueError(
                "DATABASE_URL is required when STORAGE_MODE=postgres"
            )


def _positive_int(values: Mapping[str, str], name: str, default: int) -> int:
    value = int(values.get(name, str(default)))
    if value <= 0:
        raise ValueError(f"{name} must be greater than zero")
    return value


def _non_negative_int(values: Mapping[str, str], name: str, default: int) -> int:
    value = int(values.get(name, str(default)))
    if value < 0:
        raise ValueError(f"{name} cannot be negative")
    return value


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    users: Mapped[list["User"]] = relationship(back_populates="account")


class User(Base):
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    account_id: Mapped[UUID] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    email: Mapped[Optional[str]] = mapped_column(String(320), nullable=True)
    display_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    account: Mapped[Account] = relationship(back_populates="users")
    external_identities: Mapped[list["ExternalIdentity"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class ExternalIdentity(Base):
    __tablename__ = "external_identities"
    __table_args__ = (
        UniqueConstraint("issuer", "subject", name="uq_external_identity_issuer_subject"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    issuer: Mapped[str] = mapped_column(String(2048), nullable=False)
    subject: Mapped[str] = mapped_column(String(1024), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped[User] = relationship(back_populates="external_identities")


class Database:
    def __init__(self, settings: StorageSettings) -> None:
        settings.validate()
        if settings.mode is not StorageMode.POSTGRES:
            raise ValueError("Database can only be created in postgres storage mode")

        self.engine = create_postgres_engine(settings)
        self._session_factory = sessionmaker(
            bind=self.engine,
            class_=Session,
            autoflush=False,
            expire_on_commit=False,
        )

    def sessions_for(self, owner: "OwnerContext") -> "OwnerScopedSessionFactory":
        return OwnerScopedSessionFactory(self._session_factory, owner)

    @contextmanager
    def system_session(self) -> Iterator[Session]:
        """Open a non-owner session for identity and account provisioning only."""
        with self._session_factory.begin() as database_session:
            yield database_session

    def is_ready(self) -> bool:
        with self.engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True

    def close(self) -> None:
        self.engine.dispose()


def create_postgres_engine(settings: StorageSettings) -> Engine:
    settings.validate()
    if settings.mode is not StorageMode.POSTGRES or not settings.database_url:
        raise ValueError("Postgres engine requires postgres mode and DATABASE_URL")
    return create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=settings.pool_size,
        max_overflow=settings.max_overflow,
        pool_timeout=settings.pool_timeout_seconds,
        connect_args={"connect_timeout": settings.connect_timeout_seconds},
    )


@dataclass(frozen=True)
class OwnerContext:
    account_id: UUID

    def __post_init__(self) -> None:
        if not isinstance(self.account_id, UUID):
            raise ValueError("OwnerContext requires a UUID account_id")


@dataclass(frozen=True)
class OwnerScopedSession:
    owner: OwnerContext
    session: Session


class OwnerScopedSessionFactory:
    """Creates transactional sessions that always carry an account owner."""

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        owner: OwnerContext,
    ) -> None:
        if not isinstance(owner, OwnerContext):
            raise ValueError("An OwnerContext is required for a data session factory")
        self._session_factory = session_factory
        self._owner = owner

    @contextmanager
    def session(self) -> Iterator[OwnerScopedSession]:
        with self._session_factory.begin() as database_session:
            yield OwnerScopedSession(owner=self._owner, session=database_session)


@dataclass
class PersistenceRuntime:
    settings: StorageSettings
    database: Optional[Database] = None

    def close(self) -> None:
        if self.database:
            self.database.close()


DatabaseFactory = Callable[[StorageSettings], Database]


def configure_persistence(
    readiness_registry: ReadinessRegistry,
    settings: Optional[StorageSettings] = None,
    database_factory: DatabaseFactory = Database,
) -> PersistenceRuntime:
    resolved_settings = settings or StorageSettings.from_env()
    readiness_registry.unregister("database")

    if resolved_settings.mode is StorageMode.LOCAL:
        return PersistenceRuntime(settings=resolved_settings)

    database = database_factory(resolved_settings)
    readiness_registry.register("database", database.is_ready)
    return PersistenceRuntime(settings=resolved_settings, database=database)
