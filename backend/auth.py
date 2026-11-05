import os
from dataclasses import dataclass
from enum import Enum
from typing import Mapping, Optional


class AuthMode(str, Enum):
    DISABLED = "disabled"
    TRUSTED_PROXY = "trusted_proxy"


@dataclass(frozen=True)
class AuthSettings:
    mode: AuthMode = AuthMode.DISABLED
    issuer: Optional[str] = None
    subject_header: str = "X-Auth-Request-Subject"
    email_header: str = "X-Auth-Request-Email"
    name_header: str = "X-Auth-Request-User"

    @classmethod
    def from_env(
        cls, environ: Optional[Mapping[str, str]] = None
    ) -> "AuthSettings":
        values = os.environ if environ is None else environ
        raw_mode = values.get("AUTH_MODE", AuthMode.DISABLED.value).strip().lower()
        try:
            mode = AuthMode(raw_mode)
        except ValueError as error:
            supported = ", ".join(item.value for item in AuthMode)
            raise ValueError(
                f"Unsupported AUTH_MODE {raw_mode!r}; expected one of: {supported}"
            ) from error

        settings = cls(
            mode=mode,
            issuer=values.get("AUTH_ISSUER") or None,
            subject_header=values.get(
                "AUTH_SUBJECT_HEADER", cls.subject_header
            ).strip(),
            email_header=values.get("AUTH_EMAIL_HEADER", cls.email_header).strip(),
            name_header=values.get("AUTH_NAME_HEADER", cls.name_header).strip(),
        )
        settings.validate()
        return settings

    def validate(self) -> None:
        if self.mode is AuthMode.TRUSTED_PROXY and not self.issuer:
            raise ValueError("AUTH_ISSUER is required when AUTH_MODE=trusted_proxy")
        if not self.subject_header:
            raise ValueError("AUTH_SUBJECT_HEADER cannot be empty")
        if not self.email_header:
            raise ValueError("AUTH_EMAIL_HEADER cannot be empty")
        if not self.name_header:
            raise ValueError("AUTH_NAME_HEADER cannot be empty")
