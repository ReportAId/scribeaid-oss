"""Guardrail: is this transcription a medical visit a report can be written from?

Verdicts:
- ``visit``: doctor-patient conversation, generate the report.
- ``dictation``: the doctor alone dictating notes, generate it with a note.
- ``uncertain``: ask the doctor to confirm before generating.
- ``not_visit``: block, there is nothing to report.
- ``check_failed``: the guardrail itself failed; say why, let the doctor go on.
"""

from dataclasses import dataclass
from typing import Any, Optional

import openai

VISIT = "visit"
DICTATION = "dictation"
UNCERTAIN = "uncertain"
NOT_VISIT = "not_visit"
CHECK_FAILED = "check_failed"

_LABELS = {
    "VISITA": VISIT,
    "DETTATURA": DICTATION,
    "DUBBIO": UNCERTAIN,
    "NON_VISITA": NOT_VISIT,
}

_PROMPT = """Classifica una trascrizione automatica (può contenere errori).
Rispondi con UNA etichetta sulla prima riga e, sulla seconda, una motivazione di massimo 25 parole in italiano:
VISITA: conversazione medico-paziente (anche telefonica o con un familiare) da cui si può compilare un referto.
DETTATURA: il medico da solo che detta referto o note di una visita.
DUBBIO: contenuto clinico ma non chiaramente una visita, oppure troppo breve o frammentario per decidere.
NON_VISITA: nessuna visita da refertare (chiacchiere, rumore, musica, lezioni, podcast, discussioni tra colleghi, pratiche amministrative)."""

_FAILURE_MESSAGES = {
    "timeout": "il servizio di verifica non ha risposto in tempo",
    "rate_limited": "il servizio di verifica ha ricevuto troppe richieste",
    "configuration": "il servizio di verifica non è configurato correttamente",
    "unavailable": "il servizio di verifica non è raggiungibile",
    "invalid_response": "il servizio di verifica ha dato una risposta non valida",
    "unexpected": "si è verificato un errore imprevisto durante la verifica",
}


@dataclass
class VisitCheck:
    verdict: str
    reason: str
    error: Optional[str] = None
    usage: Any = None

    def to_dict(self) -> dict:
        data = {"verdict": self.verdict, "reason": self.reason}
        if self.error:
            data["error"] = self.error
        return data


def _failed(error: str) -> VisitCheck:
    reason = (
        "Non è stato possibile verificare che la registrazione sia una visita: "
        f"{_FAILURE_MESSAGES[error]}."
    )
    return VisitCheck(CHECK_FAILED, reason, error)


def classify_failure(exc: Exception) -> str:
    if isinstance(exc, openai.APITimeoutError):
        return "timeout"
    if isinstance(exc, openai.APIConnectionError):
        return "unavailable"
    if isinstance(exc, openai.RateLimitError):
        return "rate_limited"
    if isinstance(
        exc,
        (
            openai.AuthenticationError,
            openai.PermissionDeniedError,
            openai.NotFoundError,
            openai.BadRequestError,
        ),
    ):
        return "configuration"
    if isinstance(exc, openai.APIStatusError):
        return "unavailable"
    return "unexpected"


def parse_verdict(raw: str) -> VisitCheck:
    lines = [line.strip() for line in (raw or "").strip().splitlines() if line.strip()]
    label = lines[0].strip(" .:*").upper().replace(" ", "_") if lines else ""
    verdict = _LABELS.get(label)
    if verdict is None:
        return _failed("invalid_response")
    return VisitCheck(verdict, lines[1] if len(lines) > 1 else "")


def check_visit(client: Any, model: str, transcription: str) -> VisitCheck:
    # gpt-5 family: no custom temperature, and the token limit has another name.
    limits = (
        {"max_completion_tokens": 400}
        if "gpt-5" in model.lower()
        else {"max_tokens": 80, "temperature": 0}
    )
    try:
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": _PROMPT},
                {"role": "user", "content": transcription[:4000]},
            ],
            **limits,
        )
    except Exception as exc:
        return _failed(classify_failure(exc))
    check = parse_verdict(response.choices[0].message.content or "")
    check.usage = getattr(response, "usage", None)
    return check
