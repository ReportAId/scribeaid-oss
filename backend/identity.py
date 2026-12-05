from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from fastapi import HTTPException, status
from starlette.requests import HTTPConnection
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

if __package__:
    from .auth import AuthMode, AuthSettings
    from .persistence import (
        Account,
        Database,
        ExternalIdentity,
        OwnerContext,
        User,
    )
else:
    from auth import AuthMode, AuthSettings
    from persistence import Account, Database, ExternalIdentity, OwnerContext, User


@dataclass(frozen=True)
class CurrentIdentity:
    user_id: UUID
    account_id: UUID
    issuer: str
    subject: str
    email: Optional[str]
    display_name: Optional[str]

    @property
    def owner(self) -> OwnerContext:
        return OwnerContext(account_id=self.account_id)


def _identity_from_user(
    user: User, issuer: str, subject: str
) -> CurrentIdentity:
    return CurrentIdentity(
        user_id=user.id,
        account_id=user.account_id,
        issuer=issuer,
        subject=subject,
        email=user.email,
        display_name=user.display_name,
    )


def _resolve_existing(
    database: Database,
    issuer: str,
    subject: str,
    email: Optional[str],
    display_name: Optional[str],
) -> Optional[CurrentIdentity]:
    with database.system_session() as session:
        identity = session.scalar(
            select(ExternalIdentity).where(
                ExternalIdentity.issuer == issuer,
                ExternalIdentity.subject == subject,
            )
        )
        if identity is None:
            return None

        user = identity.user
        if email is not None:
            user.email = email
        if display_name is not None:
            user.display_name = display_name
        session.flush()
        return _identity_from_user(user, issuer, subject)


def resolve_identity(
    database: Database,
    issuer: str,
    subject: str,
    email: Optional[str] = None,
    display_name: Optional[str] = None,
) -> CurrentIdentity:
    """Resolve or provision an identity without exposing an ownerless clinical session."""
    if not issuer or not subject:
        raise ValueError("issuer and subject are required")
    if len(issuer) > 2048 or len(subject) > 1024:
        raise ValueError("issuer or subject exceeds its maximum length")

    existing = _resolve_existing(database, issuer, subject, email, display_name)
    if existing is not None:
        return existing

    try:
        with database.system_session() as session:
            account = Account()
            user = User(
                account=account,
                email=email,
                display_name=display_name,
            )
            identity = ExternalIdentity(
                user=user,
                issuer=issuer,
                subject=subject,
            )
            session.add(identity)
            session.flush()
            return _identity_from_user(user, issuer, subject)
    except IntegrityError:
        # Another request may have provisioned the same (issuer, subject) pair.
        existing = _resolve_existing(database, issuer, subject, email, display_name)
        if existing is None:
            raise
        return existing


def get_current_identity(request: HTTPConnection) -> Optional[CurrentIdentity]:
    # Resolved once per request: the app-wide guard and route dependencies share it.
    if hasattr(request.state, "identity"):
        return request.state.identity
    request.state.identity = _resolve_request_identity(request)
    return request.state.identity


def _resolve_request_identity(request: HTTPConnection) -> Optional[CurrentIdentity]:
    settings: AuthSettings = request.app.state.auth_settings
    if settings.mode is AuthMode.DISABLED:
        return None

    subject = request.headers.get(settings.subject_header)
    if not subject or not subject.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated subject header is missing",
        )
    subject = subject.strip()
    email = request.headers.get(settings.email_header)
    display_name = request.headers.get(settings.name_header)
    email = email.strip() if email and email.strip() else None
    display_name = (
        display_name.strip() if display_name and display_name.strip() else None
    )
    # Some proxy setups put the provider's opaque user id in these headers
    # (e.g. oauth2-proxy with --oidc-email-claim=sub): never store it as an
    # email or show it as a name.
    if email and "@" not in email:
        email = None
    if display_name == subject:
        display_name = None

    persistence = request.app.state.persistence
    database: Optional[Database] = persistence.database
    if database is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Identity persistence is unavailable",
        )
    if settings.issuer is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Trusted proxy issuer is not configured",
        )

    return resolve_identity(database, settings.issuer, subject, email, display_name)


# Liveness and readiness probes stay reachable without a login.
_OPEN_PATHS = {"/", "/api", "/health", "/api/health", "/ready", "/api/ready"}


def require_identity_when_enabled(connection: HTTPConnection) -> None:
    """App-wide guard: with AUTH_MODE=trusted_proxy every HTTP and WebSocket
    route needs the proxy's identity headers. With auth disabled (local use)
    everything stays open."""
    path = connection.scope.get("path", "")
    root_path = connection.scope.get("root_path", "")
    if root_path and path.startswith(root_path):
        path = path[len(root_path):] or "/"
    if path in _OPEN_PATHS:
        return
    get_current_identity(connection)
