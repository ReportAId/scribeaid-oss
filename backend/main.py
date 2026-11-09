import asyncio
import os
import time
import json
import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Dict, List, Optional, Set

from fastapi import (
    Depends,
    FastAPI,
    File,
    UploadFile,
    Form,
    Response,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from openai import OpenAI
import subprocess

if __package__:
    from .api import router as api_v1_router
    from .api_contracts import install_api_error_handlers
    from .auth import AuthMode, AuthSettings
    from .identity import CurrentIdentity, get_current_identity
    from .persistence import configure_persistence
    from .readiness import readiness_registry
    from . import visit_guard
else:
    from api import router as api_v1_router
    from api_contracts import install_api_error_handlers
    from auth import AuthMode, AuthSettings
    from identity import CurrentIdentity, get_current_identity
    from persistence import configure_persistence
    from readiness import readiness_registry
    import visit_guard


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    persistence = configure_persistence(readiness_registry)
    try:
        auth_settings = AuthSettings.from_env()
        if auth_settings.mode is AuthMode.TRUSTED_PROXY and persistence.database is None:
            raise RuntimeError(
                "STORAGE_MODE=postgres is required when AUTH_MODE=trusted_proxy"
            )
        application.state.persistence = persistence
        application.state.auth_settings = auth_settings
        yield
    finally:
        readiness_registry.unregister("database")
        persistence.close()


app = FastAPI(
    title="ReportAId Backend",
    version="0.1.0",
    root_path=os.getenv("API_PREFIX", ""),
    lifespan=lifespan,
)
install_api_error_handlers(app)
app.include_router(api_v1_router)

# Configurazione logging con livello forte per errori
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("reportaid_backend")

_OPERATIONAL_LOG_FIELDS = {
    "accumulated_chars",
    "audio_bytes",
    "audio_duration",
    "audio_format",
    "cost",
    "duration_ms",
    "error_type",
    "field_count",
    "file_bytes",
    "http_status",
    "input_bytes",
    "input_tokens",
    "message_chars",
    "message_count",
    "model",
    "operation",
    "output_chars",
    "output_tokens",
    "processing_time",
    "reason",
    "section_count",
    "session_cost",
    "status",
    "total_tokens",
}

_OPERATION_METRIC_NAMES = {
    "Audio bytes": "audio_bytes",
    "Campi analizzati": "field_count",
    "Caratteri totali trascritti": "output_chars",
    "Caratteri trascritti": "output_chars",
    "Costo finale sessione": "session_cost",
    "Costo sessione totale": "session_cost",
    "Durata audio": "audio_duration",
    "Durata elaborazione": "duration_ms",
    "Durata stimata": "audio_duration",
    "File size": "file_bytes",
    "Input tokens": "input_tokens",
    "Output tokens": "output_tokens",
    "Tempo elaborazione": "processing_time",
    "Total tokens": "total_tokens",
}


def _log_event(level: int, event: str, **fields: Any) -> None:
    """Emit operational metadata without serializing request or response payloads."""
    metadata = " ".join(
        f"{key}={json.dumps(value, ensure_ascii=True)}"
        for key, value in sorted(fields.items())
        if key in _OPERATIONAL_LOG_FIELDS and value is not None
    )
    logger.log(level, "event=%s%s", event, f" {metadata}" if metadata else "")


def _log_exception(event: str, error: Exception, **fields: Any) -> None:
    response = getattr(error, "response", None)
    _log_event(
        logging.ERROR,
        event,
        error_type=type(error).__name__,
        http_status=getattr(response, "status_code", None),
        **fields,
    )

def _cors_settings() -> Dict[str, Any]:
    """Cross-origin access. The app is served same-origin, which needs no CORS.

    By default any origin may call the API but without credentials (cookies),
    so another site cannot act with a signed-in user's session. A deployment
    that serves the web app from a different origin lists it in
    CORS_ALLOW_ORIGINS (comma-separated) to allow credentials from it.
    """
    origins = [
        origin.strip()
        for origin in os.getenv("CORS_ALLOW_ORIGINS", "").split(",")
        if origin.strip()
    ]
    return {"allow_origins": origins, "allow_credentials": True} if origins else {
        "allow_origins": ["*"],
        "allow_credentials": False,
    }


app.add_middleware(
    CORSMiddleware,
    **_cors_settings(),
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConfigRequest(BaseModel):
    apiKey: Optional[str] = None
    model: Optional[str] = None


class ExtractRequest(BaseModel):
    transcriptionText: str
    doctorNotes: Optional[str] = None
    formFields: Optional[List[Dict[str, Any]]] = []


class ReportRequest(BaseModel):
    transcriptionText: str
    doctorNotes: Optional[str] = None
    customTemplate: Optional[List[Dict[str, Any]]] = None  # Template sections custom per il report
    # The doctor chose to go on after an "uncertain" or "check_failed" visit check.
    confirmed: bool = False


class SummarizeRequest(BaseModel):
    transcriptionText: str
    doctorNotes: Optional[str] = None


class AnalyzePageRequest(BaseModel):
    htmlContent: str


class ProcessTranscriptionRequest(BaseModel):
    transcription: str
    doctorNotes: Optional[str] = None
    domInfo: Optional[Dict[str, Any]] = None
    skipStructuredData: Optional[bool] = False
    customTemplate: Optional[List[Dict[str, Any]]] = None  # Template sections custom per questa visita


class GenerateStructuredDataLazyRequest(BaseModel):
    transcription: str
    doctorNotes: Optional[str] = None
    domInfo: Optional[Dict[str, Any]] = None


class ReprocessTranscriptionRequest(BaseModel):
    transcription: str
    originalSummary: Optional[str] = None
    domInfo: Optional[Dict[str, Any]] = None


class AgentFillRequest(BaseModel):
    pageHtml: str
    targetData: Dict[str, str]
    currentValues: Dict[str, str] = {}
    attempt: int = 1


class ComposeNotesRequest(BaseModel):
    data: Dict[str, Any] = {}


class PatientSummaryRequest(BaseModel):
    patient: Dict[str, Any]
    reports: List[Dict[str, Any]] = []


class VisitTemplateRequest(BaseModel):
    visitTypeName: str
    existingContent: Optional[str] = ""


class VisitGuidelinesRequest(BaseModel):
    specialty: str
    summary: Optional[str] = None
    pathologies: Optional[List[str]] = None


# Pydantic models for structured medical reports
class MedicalReportSection(BaseModel):
    """A single section of a medical report"""

    id: str = Field(
        description="Unique identifier for the section, must match exactly the id from the template"
    )
    title: str = Field(description="Display title of the section")
    order: int = Field(description="Display order of the section", ge=1, le=10)
    content: str = Field(description="Medical content for this section. Leave empty string if no relevant info found.")


class StructuredMedicalReport(BaseModel):
    """Complete structured medical report with sections"""

    sections: List[MedicalReportSection] = Field(
        description="Array of medical report sections",
    )


class GenerateTextRequest(BaseModel):
    prompt: str


class FieldMappingRequest(BaseModel):
    pageFields: List[Dict[str, Any]]
    reportData: Dict[str, Any]


REPORT_SECTION_TEMPLATES: List[Dict[str, Any]] = [
    {
        "id": "anamnesis",
        "title": "Anamnesi",
        "description": (
            "Allergie, anamnesi familiare, anamnesi fisiologica, pregressi interventi chirurgici. "
            "Se non menzionata nella conversazione, scrivi 'Non riferita'."
        ),
        "order": 1,
    },
    {
        "id": "current_evaluation",
        "title": "Valutazione odierna",
        "description": (
            "Motivo della visita odierna, esami obiettivi, trascrizione di eventuali esami "
            "o referti o documentazione portata dal paziente, descrizione della sintomatologia del paziente."
        ),
        "order": 2,
    },
    {
        "id": "conclusions",
        "title": "Conclusioni",
        "description": "Terapia e suggerimenti di follow-up.",
        "order": 3,
    },
]

REPORT_SECTION_TEMPLATE_BY_ID = {
    section["id"]: section for section in REPORT_SECTION_TEMPLATES
}


def _default_report_sections() -> List[Dict[str, Any]]:
    return [
        {
            "id": section["id"],
            "title": section["title"],
            "description": section["description"],
            "content": "",
            "order": section["order"],
        }
        for section in REPORT_SECTION_TEMPLATES
    ]


_OPENAI_API_KEY: Optional[str] = os.getenv("OPENAI_API_KEY")
# Point report generation at a different OpenAI-compatible endpoint — e.g. an
# EU-resident gateway — without touching the code. See "Data sovereignty" in the
# README.
_OPENAI_BASE_URL: Optional[str] = os.getenv("OPENAI_BASE_URL") or None
_DEFAULT_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-4.1")
_REPORT_MODEL: str = os.getenv("OPENAI_REPORT_MODEL", "gpt-5")
_TRANSCRIPTION_MODEL: str = os.getenv(
    "OPENAI_TRANSCRIPTION_MODEL", "gpt-4o-transcribe"
)
_DIARIZATION_MODELS: Set[str] = {"gpt-4o-transcribe-diarize"}
_REASONING_EFFORT: str = os.getenv("OPENAI_REASONING_EFFORT") or "low"
_VISIT_CHECK_MODEL: str = os.getenv("OPENAI_VISIT_CHECK_MODEL", "gpt-4.1-mini")

# Speech-to-text can be pointed at any server exposing an OpenAI-compatible
# /v1/audio/transcriptions endpoint — for instance a local deployment of
# ReportAId/medwhisper-large-v3-ita. This is deliberately separate from the
# chat configuration above, so the audio can stay on your own infrastructure
# while report generation still runs against a hosted LLM.
_TRANSCRIPTION_BASE_URL: Optional[str] = os.getenv("TRANSCRIPTION_BASE_URL") or None
_TRANSCRIPTION_API_KEY: Optional[str] = os.getenv("TRANSCRIPTION_API_KEY") or None

# Prezzi OpenAI per token (per 1000 tokens)
OPENAI_PRICING = {
    "gpt-4o-transcribe": 0.006,
    "gpt-4o-mini-transcribe": 0.006,  # per minuto di audio
    "gpt-4o-transcribe-diarize": 0.006,  # per minuto di audio
    "whisper-1": 0.006,  # per minuto di audio
    "gpt-3.5-turbo": {"input": 0.0015, "output": 0.002},
    "gpt-4.1-mini": {"input": 0.00015, "output": 0.0006},
    "gpt-4.1": {"input": 0.0025, "output": 0.01},
    "gpt-4": {"input": 0.03, "output": 0.06},
    "gpt-5": {"input": 0.001, "output": 0.01},  # Prezzi stimati GPT-5 standard
    "gpt-5-mini": {
        "input": 0.002,
        "output": 0.008,
    },  # Prezzi stimati GPT-5 mini - ottimizzato per performance
    "gpt-5-nano": {
        "input": 0.001,
        "output": 0.004,
    },  # Prezzi stimati GPT-5 nano - più economico
}


def _client() -> Optional[OpenAI]:
    global _OPENAI_API_KEY
    if not _OPENAI_API_KEY:
        return None
    if _OPENAI_BASE_URL:
        return OpenAI(api_key=_OPENAI_API_KEY, base_url=_OPENAI_BASE_URL)
    return OpenAI(api_key=_OPENAI_API_KEY)


def _transcription_client() -> Optional[OpenAI]:
    """Client used for speech-to-text only.

    Falls back to the regular OpenAI client unless TRANSCRIPTION_BASE_URL points
    somewhere else. Self-hosted servers generally ignore the API key, but the SDK
    requires one to be set, hence the placeholder.
    """
    if not _TRANSCRIPTION_BASE_URL:
        return _client()
    return OpenAI(
        api_key=_TRANSCRIPTION_API_KEY or _OPENAI_API_KEY or "local",
        base_url=_TRANSCRIPTION_BASE_URL,
    )


def _transcription_is_local() -> bool:
    """True when speech-to-text is served by something other than OpenAI."""
    return bool(_TRANSCRIPTION_BASE_URL)


def _calculate_text_cost(model: str, input_tokens: int, output_tokens: int) -> float:
    """Calcola il costo di una chiamata basata sui token utilizzati"""
    if model not in OPENAI_PRICING:
        logger.warning(
            f"Modello {model} non trovato nei prezzi, uso gpt-4.1-mini come fallback"
        )
        model = "gpt-4.1-mini"

    pricing = OPENAI_PRICING[model]
    if isinstance(pricing, dict):
        input_cost = (input_tokens / 1000) * pricing["input"]
        output_cost = (output_tokens / 1000) * pricing["output"]
        return input_cost + output_cost
    return 0.0


def _calculate_transcription_cost(model: str, duration_seconds: float) -> float:
    """Calcola il costo di una trascrizione basata sulla durata in secondi"""
    # A self-hosted model has no per-minute price; reporting the OpenAI fallback
    # here would just invent a number.
    if _transcription_is_local():
        return 0.0
    duration_minutes = duration_seconds / 60
    pricing = OPENAI_PRICING.get(model)
    if isinstance(pricing, (int, float)):
        return duration_minutes * pricing
    logger.warning(
        "Modello di trascrizione %s non trovato nei prezzi, uso whisper-1 come fallback",
        model,
    )
    fallback_pricing = OPENAI_PRICING.get("whisper-1", 0.0)
    return duration_minutes * fallback_pricing


def _log_operation_cost(
    operation: str, model: str, cost: float, additional_info: Dict[str, Any] = None
):
    """Log an operation's cost and non-payload usage metrics."""
    info = additional_info or {}
    metrics = {
        field_name: info[label]
        for label, field_name in _OPERATION_METRIC_NAMES.items()
        if label in info
    }
    _log_event(
        logging.INFO,
        "operation_cost",
        operation=operation,
        model=model,
        cost=round(cost, 6),
        **metrics,
    )


def _responses_text(
    client: OpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    max_output_tokens: int = 400,
    operation_name: str = "Chat Completion",
) -> str:
    """
    Generate text using OpenAI's standard chat completions API.
    """
    try:
        # Handle different parameter names for different models
        completion_params = {
            "model": model,
            "messages": messages,
        }

        # GPT-5 doesn't support custom temperature, only default (1)
        if "gpt-5" not in model.lower():
            completion_params["temperature"] = 0.1

        # GPT-5 and newer models use max_completion_tokens instead of max_tokens
        if "gpt-5" in model.lower():
            completion_params["max_completion_tokens"] = max_output_tokens
        else:
            completion_params["max_tokens"] = max_output_tokens

        response = client.chat.completions.create(**completion_params)

        # Log usage for cost tracking
        if hasattr(response, "usage") and response.usage:
            input_tokens = response.usage.prompt_tokens
            output_tokens = response.usage.completion_tokens
            cost = _calculate_text_cost(model, input_tokens, output_tokens)

            _log_operation_cost(
                operation_name,
                model,
                cost,
                {
                    "Input tokens": input_tokens,
                    "Output tokens": output_tokens,
                    "Total tokens": response.usage.total_tokens,
                },
            )

        # Extract text content from response
        content = response.choices[0].message.content
        return content.strip() if content else ""

    except Exception as e:
        _log_exception(
            "text_generation_failed",
            e,
            model=model,
            message_count=len(messages),
            operation=operation_name,
        )
        return ""


def _structured_completion(
    client: OpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    response_model: type[BaseModel],
    max_output_tokens: int = 400,
    operation_name: str = "Structured Response",
) -> BaseModel:
    """
    Generate structured output using OpenAI's Responses API with Pydantic models.
    Uses the new responses.parse API as intended for GPT-5 and structured outputs.
    """
    try:
        # Use the new Responses API with Pydantic model
        # Convert messages to the input format expected by responses API
        input_messages = [
            {"role": msg["role"], "content": msg["content"]} for msg in messages
        ]

        response = client.responses.parse(
            model=model,
            input=input_messages,
            text_format=response_model,
            reasoning={"effort": _REASONING_EFFORT},
            max_output_tokens=max_output_tokens,
        )

        # Log usage for cost tracking
        if hasattr(response, "usage") and response.usage:
            input_tokens = getattr(
                response.usage,
                "input_tokens",
                getattr(response.usage, "prompt_tokens", 0),
            )
            output_tokens = getattr(
                response.usage,
                "output_tokens",
                getattr(response.usage, "completion_tokens", 0),
            )
            total_tokens = getattr(
                response.usage, "total_tokens", input_tokens + output_tokens
            )

            cost = _calculate_text_cost(model, input_tokens, output_tokens)

            _log_operation_cost(
                operation_name,
                model,
                cost,
                {
                    "Input tokens": input_tokens,
                    "Output tokens": output_tokens,
                    "Total tokens": total_tokens,
                },
            )

        # Extract the parsed object from the response using the Responses API
        parsed_response = response.output_parsed

        if not parsed_response:
            logger.warning(
                f"Empty parsed response for {operation_name} - likely due to token limit reached"
            )

            # Try to extract raw content and parse manually as fallback
            if hasattr(response, "output_text") and response.output_text:
                try:
                    import json

                    raw_json = json.loads(response.output_text)
                    if response_model == StructuredMedicalReport:
                        parsed_response = StructuredMedicalReport(**raw_json)
                        logger.info(
                            f"Successfully manually parsed response from output_text"
                        )
                        return parsed_response
                except Exception as parse_error:
                    _log_event(
                        logging.DEBUG,
                        "structured_response_fallback_parse_failed",
                        error_type=type(parse_error).__name__,
                        operation=operation_name,
                    )

            # Return empty instance with default values for required fields
            if response_model == StructuredMedicalReport:
                from main import REPORT_SECTION_TEMPLATES

                default_sections = [
                    MedicalReportSection(
                        id=section["id"],
                        title=section["title"],
                        order=section["order"],
                        content="",
                    )
                    for section in REPORT_SECTION_TEMPLATES
                ]
                logger.info(f"Returning fallback empty sections due to parsing issue")
                return StructuredMedicalReport(sections=default_sections)
            return response_model()

        return parsed_response

    except Exception as e:
        _log_exception(
            "structured_generation_failed",
            e,
            model=model,
            message_count=len(messages),
            operation=operation_name,
        )
        # Return empty instance with default values for required fields
        if response_model == StructuredMedicalReport:
            # Create default sections to satisfy the min_length requirement
            from main import REPORT_SECTION_TEMPLATES

            default_sections = [
                MedicalReportSection(
                    id=section["id"],
                    title=section["title"],
                    order=section["order"],
                    content="",
                )
                for section in REPORT_SECTION_TEMPLATES
            ]
            return StructuredMedicalReport(sections=default_sections)
        return response_model()


def _responses_json(
    client: OpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    schema: Dict[str, Any],
    max_output_tokens: int = 400,
    operation_name: str = "Structured Response",
) -> Dict[str, Any]:
    """
    Generate structured JSON output using OpenAI's structured outputs API.
    Uses the standard chat completions API with response_format parameter.
    """
    try:
        # Extract the actual JSON schema from the wrapper
        json_schema = schema.get("schema", schema)
        schema_name = schema.get("name", "structured_response")

        # Prepare the response format for structured outputs
        response_format = {
            "type": "json_schema",
            "json_schema": {"name": schema_name, "schema": json_schema, "strict": True},
        }

        # Use the standard chat completions API with structured outputs
        # Handle different parameter names for different models
        completion_params = {
            "model": model,
            "messages": messages,
            "response_format": response_format,
        }

        # GPT-5 doesn't support custom temperature, only default (1)
        if "gpt-5" not in model.lower():
            completion_params["temperature"] = 0.1

        # GPT-5 and newer models use max_completion_tokens instead of max_tokens
        if "gpt-5" in model.lower():
            completion_params["max_completion_tokens"] = max_output_tokens
        else:
            completion_params["max_tokens"] = max_output_tokens

        response = client.chat.completions.create(**completion_params)

        # Log usage for cost tracking
        if hasattr(response, "usage") and response.usage:
            input_tokens = response.usage.prompt_tokens
            output_tokens = response.usage.completion_tokens
            cost = _calculate_text_cost(model, input_tokens, output_tokens)

            _log_operation_cost(
                operation_name,
                model,
                cost,
                {
                    "Input tokens": input_tokens,
                    "Output tokens": output_tokens,
                    "Total tokens": response.usage.total_tokens,
                },
            )

        # Extract the JSON content from the response
        content = response.choices[0].message.content
        if not content:
            logger.warning(f"Empty response content for {operation_name}")
            return {}

        return json.loads(content)

    except json.JSONDecodeError as e:
        _log_exception(
            "json_response_parse_failed",
            e,
            model=model,
            operation=operation_name,
        )
        return {}
    except Exception as e:
        _log_exception(
            "json_generation_failed",
            e,
            model=model,
            message_count=len(messages),
            operation=operation_name,
        )
        return {}


@app.post("/config/update")
def update_config(cfg: ConfigRequest) -> Dict[str, Any]:
    global _OPENAI_API_KEY, _DEFAULT_MODEL
    if cfg.apiKey:
        _OPENAI_API_KEY = cfg.apiKey
    if cfg.model:
        _DEFAULT_MODEL = cfg.model
    return {"success": True}


@app.get("/connection/test")
def test_connection() -> Dict[str, Any]:
    client = _client()
    if not client:
        return {"success": False, "error": "Client OpenAI non inizializzato"}
    try:
        # Handle different parameter names for different models
        completion_params = {
            "model": _DEFAULT_MODEL,
            "messages": [{"role": "user", "content": "Test di connessione"}],
        }

        # GPT-5 doesn't support custom temperature, only default (1)
        if "gpt-5" not in _DEFAULT_MODEL.lower():
            completion_params["temperature"] = 0.1

        # GPT-5 and newer models use max_completion_tokens instead of max_tokens
        if "gpt-5" in _DEFAULT_MODEL.lower():
            completion_params["max_completion_tokens"] = 5
        else:
            completion_params["max_tokens"] = 5

        response = client.chat.completions.create(**completion_params)

        # Log usage for cost tracking
        if hasattr(response, "usage") and response.usage:
            input_tokens = response.usage.prompt_tokens
            output_tokens = response.usage.completion_tokens
            cost = _calculate_text_cost(_DEFAULT_MODEL, input_tokens, output_tokens)

            _log_operation_cost(
                "Test Connessione",
                _DEFAULT_MODEL,
                cost,
                {
                    "Input tokens": input_tokens,
                    "Output tokens": output_tokens,
                    "Total tokens": response.usage.total_tokens,
                },
            )

        return {"success": True, "message": "Connessione riuscita"}
    except Exception as e:
        _log_exception("connection_test_failed", e, model=_DEFAULT_MODEL)
        return {"success": False, "error": str(e)}


WHISPER_HALLUCINATIONS = set(
    [
        "Sottotitoli creati dalla comunità Amara.org",
        "Sottotitoli di Sottotitoli di Amara.org",
        "Sottotitoli e revisione al canale di Amara.org",
        "Sottotitoli e revisione a cura di Amara.org",
        "Sottotitoli e revisione a cura di QTSS",
        "Sottotitoli e revisione a cura di QTSS.",
        "Sottotitoli a cura di QTSS",
    ]
)


@app.post("/audio/transcribe")
@app.post("/api/audio/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = Form("it"),
) -> Dict[str, Any]:
    client = _transcription_client()
    if not client:
        return {"error": "Client OpenAI non inizializzato. Chiave API mancante."}
    try:
        # Validate and clean language parameter
        if isinstance(language, str) and language.strip():
            clean_language = language.strip()
            # If language contains complex string, extract just the language code
            if "annotation=" in clean_language or "required=" in clean_language:
                clean_language = "it"  # fallback to Italian
        else:
            clean_language = "it"  # default fallback

        start = time.time()
        file_content = await file.read()
        _log_event(
            logging.INFO,
            "audio_transcription_started",
            model=_TRANSCRIPTION_MODEL,
            input_bytes=len(file_content),
        )

        transcription_kwargs = {
            "model": _TRANSCRIPTION_MODEL,
            "file": (file.filename, file_content),
            "language": clean_language,
        }
        if _TRANSCRIPTION_MODEL not in _DIARIZATION_MODELS:
            transcription_kwargs[
                "prompt"
            ] = (
                "Questa è una conversazione medica in italiano. Trascrivi accuratamente tutti i termini medici e clinici."
            )

        result = await asyncio.to_thread(
            client.audio.transcriptions.create, **transcription_kwargs
        )
        text = (result.text or "").strip()

        if text in WHISPER_HALLUCINATIONS:
            text = ""
            _log_event(logging.INFO, "audio_transcription_filtered", reason="hallucination")

        duration_ms = int((time.time() - start) * 1000)
        duration_seconds = duration_ms / 1000

        # Calcola e logga il costo della trascrizione
        transcription_cost = _calculate_transcription_cost(
            _TRANSCRIPTION_MODEL, duration_seconds
        )
        _log_operation_cost(
            "Trascrizione Audio",
            _TRANSCRIPTION_MODEL,
            transcription_cost,
            {
                "Durata audio": f"{duration_seconds:.2f} secondi",
                "Durata elaborazione": f"{duration_ms}ms",
                "Caratteri trascritti": len(text),
                "File size": f"{len(file_content)} bytes",
            },
        )

        _log_event(
            logging.INFO,
            "audio_transcription_completed",
            model=_TRANSCRIPTION_MODEL,
            status="success",
            duration_ms=duration_ms,
            output_chars=len(text),
        )

        return {"text": text, "duration_ms": duration_ms}
    except Exception as e:
        _log_exception("audio_transcription_failed", e, model=_TRANSCRIPTION_MODEL)
        return {"error": f"Trascrizione fallita: {e}"}


# Chunks smaller than this carry no speech (a few hundred bytes of WebM header).
_MIN_AUDIO_CHUNK_BYTES = 1024
_TRANSCRIPTION_PROMPT = (
    "Questa è una conversazione medica in italiano. "
    "Trascrivi accuratamente tutti i termini medici e clinici."
)


def _audio_format_from_mime(mime: Any) -> str:
    mime = str(mime or "").lower()
    if "webm" in mime:
        return "webm"
    if "m4a" in mime:
        return "m4a"
    if "mp3" in mime or "mpeg" in mime or "mpga" in mime:
        return "mp3"
    return "wav"


def _transcribe_audio_chunk(client: OpenAI, audio_bytes: bytes, audio_format: str) -> str:
    """Transcode one chunk to 16 kHz mono WAV and transcribe it. Blocking."""
    import tempfile

    paths: List[str] = []
    try:
        with tempfile.NamedTemporaryFile(suffix=f".{audio_format}", delete=False) as tmp:
            tmp.write(audio_bytes)
            paths.append(tmp.name)
        transcribe_path = tmp.name
        if audio_format != "wav":
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as out_wav:
                paths.append(out_wav.name)
            try:
                subprocess.run(
                    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                     "-i", tmp.name, "-ar", "16000", "-ac", "1", "-f", "wav", out_wav.name],
                    check=True,
                    timeout=30,
                )
                transcribe_path = out_wav.name
            except Exception as conv_err:
                _log_event(
                    logging.WARNING,
                    "audio_transcoding_failed",
                    error_type=type(conv_err).__name__,
                    audio_format=audio_format,
                )
        with open(transcribe_path, "rb") as f:
            kwargs: Dict[str, Any] = {
                "model": _TRANSCRIPTION_MODEL,
                "file": f,
                "language": "it",
            }
            if _TRANSCRIPTION_MODEL not in _DIARIZATION_MODELS:
                kwargs["prompt"] = _TRANSCRIPTION_PROMPT
            result = client.audio.transcriptions.create(**kwargs)
        return (result.text or "").strip()
    finally:
        for p in paths:
            try:
                os.unlink(p)
            except OSError as ce:
                _log_event(
                    logging.WARNING,
                    "temporary_audio_cleanup_failed",
                    error_type=type(ce).__name__,
                )


# Backup recordings are split into parts that stay under OpenAI's 25 MB upload
# limit (10 min of 16 kHz mono WAV is ~19 MB) and transcribed in parallel.
_RECORDING_SEGMENT_SECONDS = 600
_RECORDING_PARALLEL_SEGMENTS = 4


def _transcribe_segment(client: OpenAI, path: str) -> str:
    with open(path, "rb") as f:
        kwargs: Dict[str, Any] = {
            "model": _TRANSCRIPTION_MODEL,
            "file": f,
            "language": "it",
        }
        if _TRANSCRIPTION_MODEL not in _DIARIZATION_MODELS:
            kwargs["prompt"] = _TRANSCRIPTION_PROMPT
        text = (client.audio.transcriptions.create(**kwargs).text or "").strip()
    return "" if text in WHISPER_HALLUCINATIONS else text


def _transcribe_recording(client: OpenAI, audio_bytes: bytes, audio_format: str) -> str:
    """Transcribe a whole recording of any length. Blocking."""
    import glob
    import tempfile
    from concurrent.futures import ThreadPoolExecutor

    with tempfile.TemporaryDirectory() as tmp:
        source = os.path.join(tmp, f"recording.{audio_format}")
        with open(source, "wb") as f:
            f.write(audio_bytes)
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", source,
             "-ar", "16000", "-ac", "1", "-f", "segment",
             "-segment_time", str(_RECORDING_SEGMENT_SECONDS),
             os.path.join(tmp, "part%03d.wav")],
            check=True,
            timeout=300,
        )
        parts = sorted(glob.glob(os.path.join(tmp, "part*.wav")))
        with ThreadPoolExecutor(max_workers=_RECORDING_PARALLEL_SEGMENTS) as pool:
            texts = list(pool.map(lambda p: _transcribe_segment(client, p), parts))
    return " ".join(t for t in texts if t)


@app.post("/audio/transcribe-recording")
@app.post("/api/audio/transcribe-recording")
async def transcribe_recording(
    response: Response, file: UploadFile = File(...)
) -> Dict[str, Any]:
    """Transcribe the browser's backup of a whole visit, used when the live
    transcription lost pieces."""
    client = _transcription_client()
    if not client:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"error": "Trascrizione non disponibile."}
    audio_bytes = await file.read()
    audio_format = _audio_format_from_mime(file.content_type)
    start = time.time()
    _log_event(
        logging.INFO,
        "recording_transcription_started",
        input_bytes=len(audio_bytes),
        audio_format=audio_format,
    )
    try:
        text = await asyncio.to_thread(
            _transcribe_recording, client, audio_bytes, audio_format
        )
    except Exception as e:
        _log_exception("recording_transcription_failed", e, model=_TRANSCRIPTION_MODEL)
        response.status_code = status.HTTP_502_BAD_GATEWAY
        return {"error": "Trascrizione della registrazione non riuscita."}
    _log_event(
        logging.INFO,
        "recording_transcription_completed",
        model=_TRANSCRIPTION_MODEL,
        duration_ms=int((time.time() - start) * 1000),
        output_chars=len(text),
    )
    return {"text": text}

# WebSocket endpoint for streaming transcription
@app.websocket("/transcribe")
@app.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket):
    _log_event(logging.INFO, "transcription_websocket_connecting")
    await websocket.accept()
    _log_event(logging.INFO, "transcription_websocket_connected")

    client = _transcription_client()
    if not client:
        _log_event(logging.ERROR, "transcription_websocket_unavailable")
        await websocket.send_text(
            json.dumps({"error": "OpenAI client not initialized"})
        )
        await websocket.close()
        return

    accumulated_text = ""
    total_session_cost = 0.0
    _log_event(logging.INFO, "transcription_websocket_ready")

    try:
        while True:
            # Receive audio data from client
            message = await websocket.receive_text()

            try:
                data = json.loads(message)
            except json.JSONDecodeError as e:
                _log_event(
                    logging.WARNING,
                    "transcription_websocket_message_rejected",
                    error_type=type(e).__name__,
                    message_chars=len(message),
                )
                continue

            if data.get("type") == "audio_chunk":
                # Process audio chunk for transcription
                audio_data = data.get("audio")
                if audio_data:
                    try:
                        import base64

                        audio_bytes = base64.b64decode(audio_data)
                        audio_format = _audio_format_from_mime(data.get("mime"))
                        _log_event(
                            logging.INFO,
                            "transcription_chunk_received",
                            input_bytes=len(audio_bytes),
                            audio_format=audio_format,
                        )
                        if len(audio_bytes) < _MIN_AUDIO_CHUNK_BYTES:
                            # A near-empty chunk (e.g. stop right after a restart)
                            # has no speech and OpenAI rejects it with a 400.
                            _log_event(
                                logging.INFO,
                                "transcription_chunk_filtered",
                                reason="too_small",
                            )
                            continue

                        # The OpenAI SDK and ffmpeg are blocking: run them in a
                        # thread so one visit does not stall every other request.
                        chunk_start_time = time.time()
                        chunk_text = await asyncio.to_thread(
                            _transcribe_audio_chunk, client, audio_bytes, audio_format
                        )
                        processing_time = time.time() - chunk_start_time

                        # Stima durata audio: ~5 secondi per chunk standard
                        estimated_audio_duration = 5.0
                        chunk_cost = _calculate_transcription_cost(
                            _TRANSCRIPTION_MODEL, estimated_audio_duration
                        )
                        total_session_cost += chunk_cost
                        _log_operation_cost(
                            "Streaming Transcription Chunk",
                            _TRANSCRIPTION_MODEL,
                            chunk_cost,
                            {
                                "Audio bytes": len(audio_bytes),
                                "Tempo elaborazione": f"{processing_time:.2f} secondi",
                                "Costo sessione totale": f"${total_session_cost:.6f}",
                            },
                        )

                        if chunk_text and chunk_text not in WHISPER_HALLUCINATIONS:
                            accumulated_text += (
                                " " if accumulated_text else ""
                            ) + chunk_text
                            _log_event(
                                logging.INFO,
                                "transcription_chunk_completed",
                                model=_TRANSCRIPTION_MODEL,
                                duration_ms=int(processing_time * 1000),
                                output_chars=len(chunk_text),
                                accumulated_chars=len(accumulated_text),
                            )
                            await websocket.send_text(
                                json.dumps(
                                    {
                                        "type": "transcription_chunk",
                                        "text": chunk_text,
                                        "accumulated": accumulated_text,
                                    }
                                )
                            )
                        else:
                            _log_event(
                                logging.INFO,
                                "transcription_chunk_filtered",
                                reason="empty_or_hallucination",
                            )

                    except Exception as e:
                        _log_exception(
                            "transcription_chunk_failed",
                            e,
                            model=_TRANSCRIPTION_MODEL,
                        )
                        await websocket.send_text(
                            json.dumps(
                                {
                                    "type": "error",
                                    "message": f"Transcription error: {str(e)}",
                                }
                            )
                        )
            elif data.get("type") == "stop":
                # Send final accumulated transcription
                # Log del costo totale della sessione
                _log_operation_cost(
                    "Sessione Streaming Completa",
                    _TRANSCRIPTION_MODEL,
                    total_session_cost,
                    {
                        "Caratteri totali trascritti": len(accumulated_text),
                        "Costo finale sessione": f"${total_session_cost:.6f}",
                    },
                )

                final_response = {
                    "type": "final_transcription",
                    "text": accumulated_text,
                }
                _log_event(
                    logging.INFO,
                    "transcription_websocket_completed",
                    status="success",
                    output_chars=len(accumulated_text),
                )
                await websocket.send_text(json.dumps(final_response))
                break

    except WebSocketDisconnect:
        _log_event(logging.INFO, "transcription_websocket_disconnected")
    except Exception as e:
        _log_exception("transcription_websocket_failed", e)
        try:
            await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
        except Exception:
            _log_event(logging.WARNING, "transcription_websocket_error_send_failed")
    finally:
        _log_event(logging.INFO, "transcription_websocket_closing")
        try:
            await websocket.close()
        except Exception:
            pass


def _normalize_options(options: Any) -> List[str]:
    if not options:
        return []
    out: List[str] = []
    for opt in options:
        if isinstance(opt, str):
            s = opt.strip()
            if s:
                out.append(s)
        elif isinstance(opt, dict):
            text = opt.get("text") or opt.get("value") or ""
            text = str(text).strip()
            if text and not text.startswith("--") and not text.startswith(".."):
                out.append(text)
    return out


@app.post("/text/extract-structured-data")
@app.post("/api/text/extract-structured-data")
def extract_structured_data(req: ExtractRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.transcriptionText or not req.transcriptionText.strip():
        raise RuntimeError("Nessun testo di trascrizione fornito per l'estrazione")

    field_info: List[Dict[str, Any]] = []
    for f in req.formFields or []:
        info: Dict[str, Any] = {
            "name": f.get("name") or "",
            "type": f.get("type") or "",
            "label": f.get("label") or f.get("name") or "",
        }
        if f.get("sectionHeading"):
            info["section"] = f.get("sectionHeading")
        if f.get("context"):
            info["context"] = f.get("context")
        opts = _normalize_options(f.get("options")) if f.get("type") == "select" else []
        if opts:
            info["options"] = opts
        field_info.append(info)

    if field_info:
        fields_desc = []
        for f in field_info:
            desc = f"- {f['label']} ({f['name']}): {f['type']}"
            if f.get("section"):
                desc += f'\n  Section: "{f["section"]}"'
            if f.get("context"):
                desc += f'\n  Context: "{f["context"]}"'
            if f.get("options"):
                desc += f"\n  Options: [{' | '.join(f['options'])}]"
            fields_desc.append(desc)

        system_prompt = (
            "Stai analizzando una dettatura medica vocale che è stata trascritta in testo. Questa trascrizione potrebbe contenere errori.\n\n"
            "Prima, correggi errori evidenti di riconoscimento vocale.\n\n"
            "Poi, estrai SOLO le informazioni esplicitamente dette dal medico, mappandole su questi specifici campi del modulo trovati nella pagina corrente:\n"
            + "\n\n".join(fields_desc)
            + "\n\nPer OGNI campo SELECT, il valore restituito DEVE essere ESATTAMENTE una delle stringhe opzione fornite. Non tradurre/modificare le opzioni.\n"
            "Restituisci JSON con i nomi dei campi come chiavi e i valori estratti come valori."
        )
    else:
        system_prompt = "Stai analizzando una dettatura medica vocale che è stata trascritta in testo. Correggi errori evidenti. Poi estrai SOLO informazioni esplicitamente dette che si trovano tipicamente nelle cartelle cliniche. Restituisci un oggetto JSON con nomi dei campi e valori."

    user_content = f"Estrai dati basandoti sui seguenti dati:\n<trancription>{req.transcriptionText}</trancription>\n\n"
    if req.doctorNotes:
        user_content += f"<doctorNotes>\n{req.doctorNotes}</doctorNotes>\n\n"

    schema = {
        "name": "structured_fields",
        "schema": {
            "type": "object",
            "additionalProperties": {
                "anyOf": [
                    {"type": "string"},
                    {"type": "number"},
                    {"type": "boolean"},
                    {"type": "array", "items": {}},
                    {"type": "object"},
                    {"type": "null"},
                ]
            },
        },
    }

    data = _responses_json(
        client,
        _DEFAULT_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        schema=schema,
        operation_name="Estrazione Dati Strutturati",
    )

    if not isinstance(data, dict):
        data = {}

    # Post-validate select fields to enforce allowed options
    for f in field_info:
        if f.get("type") == "select" and f.get("options") and data.get(f["name"]):
            value = str(data[f["name"]]).strip()
            if value not in f["options"]:
                # map to first non-placeholder option
                for opt in f["options"]:
                    if opt and not opt.startswith("--") and not opt.startswith("-"):
                        data[f["name"]] = opt
                        break

    return data


@app.post("/report/generate")
@app.post("/api/report/generate")
def generate_report(req: ReportRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.transcriptionText or not req.transcriptionText.strip():
        raise RuntimeError("Nessun testo di trascrizione fornito per il riassunto")

    if not req.customTemplate:
        raise RuntimeError(
            "Nessun template di sezioni fornito per la generazione del report"
        )

    started_at = time.monotonic()
    _log_event(
        logging.INFO,
        "report_generation_started",
        model=_REPORT_MODEL,
        section_count=len(req.customTemplate),
    )

    visit_check = None
    if not req.confirmed:
        visit_check = visit_guard.check_visit(
            client, _VISIT_CHECK_MODEL, req.transcriptionText
        )
        if visit_check.usage:
            _log_operation_cost(
                "Check Rilevanza Medica",
                _VISIT_CHECK_MODEL,
                _calculate_text_cost(
                    _VISIT_CHECK_MODEL,
                    visit_check.usage.prompt_tokens,
                    visit_check.usage.completion_tokens,
                ),
                {"Input tokens": visit_check.usage.prompt_tokens},
            )
        _log_event(
            logging.INFO,
            "visit_check_completed",
            status=visit_check.verdict,
            error_type=visit_check.error,
        )
        if visit_check.verdict in (
            visit_guard.NOT_VISIT,
            visit_guard.UNCERTAIN,
            visit_guard.CHECK_FAILED,
        ):
            blocked = {
                "report": "",
                "sections": [],
                "visit_check": visit_check.to_dict(),
                "message": visit_check.reason,
            }
            if visit_check.verdict == visit_guard.NOT_VISIT:
                # Kept for clients that only know the original yes/no check.
                blocked["is_medical"] = False
            return blocked


    template_sections = req.customTemplate

    # Crea una descrizione strutturata delle sezioni per il prompt
    num_sections = len(template_sections)
    section_names = [
        section.get("title") or section["id"] for section in template_sections
    ]

    section_descriptions = f"""NUMERO TOTALE DI SEZIONI: {num_sections}

ELENCO SEZIONI: {", ".join(section_names)}

DESCRIZIONE DETTAGLIATA DI OGNI SEZIONE:
"""

    for idx, section in enumerate(template_sections, 1):
        section_title = section.get("title") or section["id"]
        section_desc = section.get("description") or ""
        section_descriptions += f"""
--- SEZIONE {idx}/{num_sections}: {section_title} ---
DESCRIPTION START:
{section_desc}
DESCRIPTION END:
"""

    system_prompt = f"""
Sei un assistente che scrive, per conto del medico, le sezioni di un referto clinico a partire dalla trascrizione automatica di una visita medico-paziente.
Il risultato è il testo delle sezioni del referto, che il medico firmerà come proprio documento: non è un resoconto o un riassunto della conversazione.
Ogni informazione deve essere stata detta durante la visita o scritta nelle note del medico.
Un'informazione mancante è accettabile; un'informazione inventata o dedotta è un errore grave.

### Struttura del referto
Il referto è composto dalle seguenti sezioni:
{section_descriptions}
Le descrizioni indicano COSA PUÒ andare in ciascuna sezione, non una lista da completare:
includi solo le voci di cui si è effettivamente parlato e ometti tutte le altre, senza scrivere che mancano.

### Regole di fedeltà
- Riporta solo fatti detti esplicitamente. Non aggiungere diagnosi, ipotesi, raccomandazioni, segni d'allarme, controlli o indicazioni di monitoraggio che non sono stati dati.
- Non scrivere l'effetto di una terapia (beneficio, miglioramento, risposta, "non specificato") se nessuno ne ha parlato: riporta solo che il farmaco è stato assunto.
- Non scrivere assenze ("nessun altro sintomo", "nega allergie", "parametri nella norma") se non sono state dette esplicitamente nella visita.
- Non rendere più specifico ciò che è vago: se il paziente dice "problemi di cuore" o "una pastiglia per la pressione", riportalo così, senza trasformarlo in una diagnosi o in un nome di farmaco.
- Se il paziente è incerto (es. "la simvastatina o la rosuvastatina, non ricordo"), riporta l'incertezza.
- Farmaci, dosaggi, numeri, date e misurazioni: riportali esattamente come detti. Non aggiungere un dosaggio o una posologia non pronunciati.
- Diagnosi, ipotesi e valutazioni vanno incluse solo se espresse durante la visita, mantenendo il grado di certezza detto (es. "probabile", "sembra", "da confermare").

### Errori di trascrizione
- Il testo viene da una trascrizione automatica: può contenere parole spezzate o storpiate.
- Ricomponi una parola solo se la ricostruzione è certa (es. "paracetam... molo" → "paracetamolo").
- Se una parola importante (farmaco, dose, numero, diagnosi) è incomprensibile o ambigua, non indovinarla: riportala come trascritta seguita da "[?]".
- La trascrizione non distingue medico e paziente: attribuisci i ruoli solo quando è evidente.
- Ignora saluti, convenevoli e parti non cliniche.

### Voce del referto
- Il referto è scritto dal medico: non nominare mai "il medico" e non raccontare la visita (niente "il medico riferisce", "secondo il medico", "durante la visita è stato detto", "diagnosi formulata dal medico").
- Ciò che dice il paziente: "Il paziente riferisce…", "Il paziente nega…".
- Ciò che dice o rileva il medico diventa testo refertistico impersonale: rilievi ("Si rileva…", "Gola arrossata, senza placche"), valutazioni ("Quadro compatibile con lombalgia muscolare", "Al momento non si rilevano elementi di gravità"), indicazioni ("Si consiglia…", "Si prescrive…", "Controllo tra una settimana").

### Stile
- Stile refertistico professionale e sintetico, in terza persona per il paziente.
- La lunghezza segue il contenuto: una riga se è stato detto poco.
- Se per una sezione non è stato detto nulla di pertinente, lascia il campo content vuoto.
""".strip()

    user_content = f"""
TRASCRIZIONE DELLA VISITA:
{req.transcriptionText}
""".strip()

    if req.doctorNotes:
        user_content += (
            f"\n\nNOTE DEL MEDICO:\n{req.doctorNotes}\n"
            "Le note del medico integrano la trascrizione. In caso di conflitto, "
            "le note del medico hanno priorità sulla trascrizione."
        )

    # Use Pydantic model for structured output - much cleaner!
    # Increase token limit for GPT-5 to allow complete section content generation
    # GPT-5 needs more tokens for structured JSON output with content
    max_tokens = 10000

    structured_report = _structured_completion(
        client,
        _REPORT_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        response_model=StructuredMedicalReport,
        max_output_tokens=max_tokens,
        operation_name="Generazione Report Strutturato",
    )

    # Convert Pydantic model to dict for processing
    raw = structured_report.model_dump() if structured_report else {"sections": []}

    sections_payload = []
    if isinstance(raw, dict) and isinstance(raw.get("sections"), list):
        sections_payload = raw["sections"]  # type: ignore[assignment]

    normalized_entries: List[Dict[str, Any]] = []
    for item in sections_payload:
        if not isinstance(item, dict):
            continue
        entry_id = str(item.get("id", "")).strip()
        if not entry_id:
            continue
        normalized_entries.append(
            {
                "id": entry_id,
                "title": str(item.get("title") or entry_id),
                "description": str(item.get("description") or ""),
                "content": str(item.get("content") or ""),
                "order": item.get("order")
                if isinstance(item.get("order"), int)
                else None,
            }
        )

    normalized_map_by_id = {entry["id"]: entry for entry in normalized_entries}
    normalized_map_by_title: Dict[str, Dict[str, Any]] = {}
    for entry in normalized_entries:
        title_key = str(entry.get("title") or entry["id"]).strip().lower()
        if title_key and title_key not in normalized_map_by_title:
            normalized_map_by_title[title_key] = entry

    final_sections: List[Dict[str, Any]] = []

    for index, template in enumerate(template_sections, start=1):
        template_id = str(template.get("id") or "").strip()
        template_title = str(template.get("title") or template_id)

        payload = normalized_map_by_id.get(template_id)
        if not payload:
            payload = normalized_map_by_title.get(template_title.strip().lower())

        section_data = dict(template)
        section_data.setdefault("description", "")

        if payload:
            section_data["title"] = str(payload.get("title") or template_title)
            section_data["content"] = str(payload.get("content") or "").strip()
            payload_order = payload.get("order")
        else:
            section_data["title"] = template_title
            section_data["content"] = ""
            payload_order = None

        template_order = template.get("order")
        section_data["order"] = (
            template_order
            if isinstance(template_order, int)
            else payload_order
            if isinstance(payload_order, int)
            else index
        )

        final_sections.append(section_data)

    final_sections.sort(key=lambda section: section.get("order") or 0)

    report_content = json.dumps(final_sections, ensure_ascii=False)

    _log_event(
        logging.INFO,
        "report_generation_completed",
        model=_REPORT_MODEL,
        status="success",
        duration_ms=int((time.monotonic() - started_at) * 1000),
        section_count=len(final_sections),
    )

    result = {"report": report_content, "sections": final_sections}
    if visit_check is not None:
        result["visit_check"] = visit_check.to_dict()
    return result


@app.post("/text/summarize")
@app.post("/api/text/summarize")
def summarize_text(req: SummarizeRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.transcriptionText or not req.transcriptionText.strip():
        raise RuntimeError("Nessun testo di trascrizione fornito per il riassunto")

    messages = [
        {
            "role": "system",
            "content": "Crea un rapporto clinico conciso in italiano utilizzando solo informazioni esplicitamente dette. Correggi errori evidenti di trascrizione.\n\nFORMATTAZIONE: Usa SOLO testo semplice. NON usare **grassetto**, *corsivo*, # titoli, o formattazione markdown. Usa trattini (-) per elenchi.",
        },
        {
            "role": "user",
            "content": (
                f"Ecco i dati per il rapporto: <transcription>{req.transcriptionText}</transcription>\n\n"
                + (
                    f"<doctorNotes>{req.doctorNotes}</doctorNotes>\n\n"
                    if req.doctorNotes
                    else ""
                )
            ),
        },
    ]

    text = _responses_text(
        client,
        _DEFAULT_MODEL,
        messages=messages,
        max_output_tokens=400,
        operation_name="Riassunto Testo",
    )
    return {"summary": text}


@app.post("/page/analyze")
@app.post("/api/page/analyze")
def analyze_page(req: AnalyzePageRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.htmlContent:
        raise RuntimeError("Nessun contenuto HTML fornito per l'analisi")

    html = req.htmlContent[:50000]
    system_prompt = "Analizza l'HTML per i campi di input (input, textarea, select) che potrebbero essere compilati con informazioni da una dettatura medica. Estrai nome, id, tipo, etichetta, opzioni, scopo, sezione."

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": f"HTML:\n\n{html}"},
    ]
    text = _responses_text(
        client,
        _DEFAULT_MODEL,
        messages=messages,
        max_output_tokens=400,
        operation_name="Analisi Pagina HTML",
    )
    import json

    try:
        data = json.loads(text or "{}")
    except Exception:
        data = {"count": 0, "fields": []}
    if "fields" not in data:
        data["fields"] = []
    if "count" not in data:
        data["count"] = len(data["fields"]) if isinstance(data["fields"], list) else 0
    return data


@app.post("/audio/process")
@app.post("/api/audio/process")
async def process_audio(
    file: UploadFile = File(...),
    doctorNotes: Optional[str] = Form(None),
    domInfo: Optional[str] = Form(None),
) -> Dict[str, Any]:
    try:
        # Transcribe
        tx = await transcribe_audio(file)
        if "error" in tx:
            return {"error": tx["error"]}

        text = tx.get("text", "")
        if not text:
            return {"error": "Il risultato della trascrizione è vuoto"}

        fields = []
        if domInfo:
            try:
                di = json.loads(domInfo)
                fields = di.get("fields", []) if isinstance(di, dict) else []
            except Exception:
                fields = []

        # Parallel-ish sequential calls
        try:
            report = generate_report(
                ReportRequest(transcriptionText=text, doctorNotes=doctorNotes)
            )
        except Exception as e:
            default_sections = _default_report_sections()
            report = {
                "report": json.dumps(default_sections, ensure_ascii=False),
                "sections": default_sections,
            }
            _log_exception("audio_report_generation_failed", e)

        try:
            structured = extract_structured_data(
                ExtractRequest(
                    transcriptionText=text, doctorNotes=doctorNotes, formFields=fields
                )
            )
        except Exception as e:
            structured = {}
            _log_exception("audio_structured_data_extraction_failed", e)

        sections = report.get("sections") if isinstance(report, dict) else None
        if not isinstance(sections, list):
            sections = _default_report_sections()

        report_content = report.get("report") if isinstance(report, dict) else None
        if not isinstance(report_content, str) or not report_content:
            report_content = json.dumps(sections, ensure_ascii=False)

        return {
            "transcription": text,
            "summary": report_content,
            "sections": sections,
            "structured_data": structured,
        }
    except Exception as e:
        _log_exception("audio_processing_failed", e)
        return {"error": str(e)}


@app.post("/transcription/process")
@app.post("/api/transcription/process")
def process_transcription(req: ProcessTranscriptionRequest) -> Dict[str, Any]:
    if not req.transcription or not req.transcription.strip():
        raise RuntimeError("Il testo di trascrizione è richiesto")

    rep = generate_report(
        ReportRequest(
            transcriptionText=req.transcription, 
            doctorNotes=req.doctorNotes,
            customTemplate=req.customTemplate
        )
    )

    structured: Dict[str, Any] = {}
    has_fields = bool(
        req.domInfo
        and isinstance(req.domInfo.get("fields", []), list)
        and len(req.domInfo["fields"]) > 0
    )
    if not req.skipStructuredData and has_fields:
        structured = extract_structured_data(
            ExtractRequest(
                transcriptionText=req.transcription,
                doctorNotes=req.doctorNotes,
                formFields=req.domInfo["fields"],
            )
        )

    sections = rep.get("sections") if isinstance(rep, dict) else None
    if not isinstance(sections, list):
        sections = _default_report_sections()

    summary_content = rep.get("report") if isinstance(rep, dict) else None
    if not isinstance(summary_content, str) or not summary_content:
        summary_content = json.dumps(sections, ensure_ascii=False)

    return {
        "transcription": req.transcription,
        "summary": summary_content,
        "sections": sections,
        "structured_data": structured,
    }


@app.post("/transcription/structured-data-lazy")
@app.post("/api/transcription/structured-data-lazy")
def generate_structured_data_lazy(
    req: GenerateStructuredDataLazyRequest,
) -> Dict[str, Any]:
    if not req.transcription or not req.transcription.strip():
        raise RuntimeError("Il testo di trascrizione è richiesto")
    fields = (req.domInfo or {}).get("fields", [])
    if not fields:
        return {}
    return extract_structured_data(
        ExtractRequest(
            transcriptionText=req.transcription,
            doctorNotes=req.doctorNotes,
            formFields=fields,
        )
    )


@app.post("/transcription/reprocess")
@app.post("/api/transcription/reprocess")
def reprocess_transcription(req: ReprocessTranscriptionRequest) -> Dict[str, Any]:
    if not _client():
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.transcription or not req.transcription.strip():
        raise RuntimeError("Nessun testo di trascrizione fornito per la rielaborazione")
    fields = (req.domInfo or {}).get("fields", [])
    structured = extract_structured_data(
        ExtractRequest(
            transcriptionText=req.transcription,
            doctorNotes=req.originalSummary,
            formFields=fields,
        )
    )
    summary = req.originalSummary or summarize_text(
        SummarizeRequest(transcriptionText=req.transcription)
    ).get("summary", "")
    return {
        "transcription": req.transcription,
        "summary": summary,
        "structured_data": structured,
    }


@app.post("/agent/fill")
@app.post("/api/agent/fill")
def agent_fill(req: AgentFillRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.pageHtml or not req.targetData:
        raise RuntimeError(
            "L'HTML della pagina e i dati target sono richiesti per la compilazione automatica del modulo"
        )

    system_prompt = "Sei un agente intelligente per la compilazione di moduli web. Analizza lo stato attuale di una pagina web e fornisci azioni specifiche per compilare i campi del modulo con i dati target."
    user_prompt = (
        "DATI TARGET DA INSERIRE:\n"
        + (str(req.targetData))
        + "\n\nVALORI ATTUALI DEI CAMPI (se presenti):\n"
        + (str(req.currentValues))
        + "\n\nHTML PAGINA ATTUALE:\n"
        + req.pageHtml[:40000]
    )

    plan_text = _responses_text(
        client,
        os.getenv("OPENAI_AGENT_MODEL", _DEFAULT_MODEL),
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        max_output_tokens=600,
        operation_name="Compilazione Automatica Form",
    )
    import json

    try:
        data = json.loads(plan_text or "{}")
    except Exception:
        data = {
            "status": "in_progress",
            "confidence": 50,
            "actions": [],
            "analysis": {
                "fields_found": [],
                "fields_completed": [],
                "fields_remaining": [],
                "issues": [],
            },
        }
    return data


@app.post("/notes/compose")
@app.post("/api/notes/compose")
def compose_notes(req: ComposeNotesRequest) -> Dict[str, Any]:
    data = req.data or {}
    # If there's an existing raw note, ask the model to structure sections
    raw_note = None
    for key in ["notes", "note", "additionalNote"]:
        if isinstance(data.get(key), str):
            raw_note = data.get(key)
            break
    client = _client()
    if not client or not raw_note:
        return {"notes": raw_note or ""}
    example_user = {
        "anamnesi": "Paziente con storia di ipertensione dal 2015.",
        "diagnosi": "Ipertensione essenziale",
        "followups": "Controllo pressorio tra 6 mesi",
        "notes": "",
    }
    example_assistant = "Anamnesi Patologica Remota:\nPaziente con storia di ipertensione dal 2015.\n\nFollow up:\nControllo pressorio tra 6 mesi."
    system_prompt = (
        'Sei un assistente clinico. Ti verrà fornito un oggetto JSON con campi potenzialmente già mappati e un campo generico "notes".'
        ' Devi produrre il contenuto di "notes" strutturando il testo in sezioni con i seguenti titoli:'
        " Anamnesi Patologica Remota, Anamnesi Patologica Prossima, Esame Obiettivo, Follow up."
        " Inserisci solo le sezioni con contenuto, non duplicare informazioni già presenti, mantieni la lingua originale."
        " Restituisci solo il testo finale.\n\n"
        "FORMATTAZIONE: Usa SOLO testo semplice. NON usare **grassetto**, *corsivo*, # titoli, o formattazione markdown. Usa trattini (-) per elenchi."
    )
    import json

    messages = [
        {"role": "system", "content": system_prompt},
        {
            "role": "user",
            "content": json.dumps(example_user, indent=2, ensure_ascii=False),
        },
        {"role": "assistant", "content": example_assistant},
        {"role": "user", "content": json.dumps(data, indent=2, ensure_ascii=False)},
    ]
    text = _responses_text(
        _client(),
        _DEFAULT_MODEL,
        messages=messages,
        max_output_tokens=400,
        operation_name="Composizione Note",
    )
    return {"notes": text}


@app.post("/patient/summary")
@app.post("/api/patient/summary")
def patient_summary(req: PatientSummaryRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    p = req.patient
    reports = req.reports or []
    formatted_reports = (
        "\n\n".join([f"{r.get('date', '')}\n{r.get('content', '')}" for r in reports])
        if reports
        else "Nessun rapporto disponibile"
    )
    system_prompt = (
        "Sei un assistente medico. Genera un riassunto del paziente strutturato e clinicamente conciso in italiano.\n\n"
        "IMPORTANTE: Rispondi SOLO con un oggetto JSON valido nel seguente formato:\n"
        "{\n"
        '  "summary": "Breve riassunto clinico in una frase",\n'
        '  "primaryConditions": ["Diagnosi 1", "Diagnosi 2", "..."]\n'
        "}\n\n"
        "Non includere testo aggiuntivo, solo il JSON."
    )
    user = (
        f"Nome Paziente: {p.get('name', '')} {p.get('surname', '')}\n"
        f"Data di Nascita: {p.get('dateOfBirth', 'N/A')}\n"
        f"Riassunto Medico Attuale: {p.get('summary', 'N/A')}\n"
        f"Condizioni Attuali: {p.get('pathologies', 'N/A')}\n"
        f"Rapporti: {formatted_reports}"
    )
    text = _responses_text(
        client,
        _DEFAULT_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user},
        ],
        max_output_tokens=400,
        operation_name="Riassunto Paziente",
    )
    import json

    try:
        parsed = json.loads(text or "{}")
        # Validate that we have the expected structure
        if "summary" not in parsed or "primaryConditions" not in parsed:
            raise ValueError("Missing required fields")
    except Exception as e:
        _log_event(
            logging.WARNING,
            "patient_summary_parse_failed",
            error_type=type(e).__name__,
        )
        # Try to parse manually from structured text
        lines = (text or "").strip().split("\n")
        summary_text = ""
        conditions = []

        for line in lines:
            line = line.strip()
            if line.upper().startswith("RIASSUNTO:"):
                summary_text = line[10:].strip()
            elif line.upper().startswith("CONDIZIONI PRIMARIE:"):
                conditions_text = line[20:].strip()
                if conditions_text and conditions_text != "N/A":
                    # Split by common delimiters
                    conditions = [
                        c.strip()
                        for c in conditions_text.replace("-", ",").split(",")
                        if c.strip()
                    ]

        parsed = {
            "summary": summary_text or text or "",
            "primaryConditions": conditions,
        }
    return {
        "summary": parsed.get("summary", ""),
        "primaryConditions": parsed.get("primaryConditions", []),
    }


@app.post("/visit/template")
@app.post("/api/visit/template")
def visit_template(req: VisitTemplateRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.visitTypeName.strip():
        raise RuntimeError(
            "Il nome del tipo di visita è richiesto per la generazione del template"
        )

    system_prompt = (
        "Sei un esperto di documentazione medica. Crea un template completo e professionale per visite mediche in italiano usando Markdown."
        " Usa intestazioni (##), punti elenco e segnaposto '- Campo da compilare:' adattati al tipo specifico di visita."
    )
    user_prompt = (
        f'Crea un template professionale per visite mediche per: "{req.visitTypeName}"\n\n'
        "Includi sezioni per Anamnesi, Esame Obiettivo, Valutazione, Piano Terapeutico, Follow-up."
    )
    if req.existingContent and req.existingContent.strip():
        user_prompt += (
            f"\n\nContenuto esistente da migliorare/espandere:\n{req.existingContent}"
        )

    template = _responses_text(
        client,
        _DEFAULT_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        max_output_tokens=1500,
        operation_name="Template Visita",
    )
    return {"template": template}


@app.post("/visit/guidelines")
@app.post("/api/visit/guidelines")
def visit_guidelines(req: VisitGuidelinesRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    if not req.specialty:
        raise RuntimeError("La specialità è richiesta per generare le linee guida")
    system_prompt = "Sei un assistente medico specializzato nella generazione di linee guida per visite. Fornisci un elenco puntato molto breve in italiano di domande/argomenti, esami/test e note adattate alla specialità e al contesto del paziente."
    user = f"Specialità del Medico: {req.specialty}"
    if req.summary:
        user += f"\nRiassunto Paziente: {req.summary}"
    if req.pathologies:
        user += f"\nPatologie del Paziente: {', '.join(req.pathologies)}"
    guidelines_model = os.getenv("OPENAI_GUIDELINES_MODEL") or _DEFAULT_MODEL
    guidelines = _responses_text(
        client,
        guidelines_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user},
        ],
        max_output_tokens=800,
        operation_name="Linee Guida Visita",
    )
    return {"guidelines": guidelines}


@app.post("/text/generate")
@app.post("/api/text/generate")
def generate_text(req: GenerateTextRequest) -> Dict[str, Any]:
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")
    text = _responses_text(
        client,
        _DEFAULT_MODEL,
        messages=[{"role": "user", "content": req.prompt}],
        max_output_tokens=400,
        operation_name="Generazione Testo",
    )
    return {"text": text}


@app.post("/fields/map")
@app.post("/api/fields/map")
def map_fields_intelligently(req: FieldMappingRequest) -> Dict[str, Any]:
    """
    AI-powered intelligent mapping between page form fields and report data.
    Uses OpenAI to understand semantic relationships and create optimal mappings.
    """
    client = _client()
    if not client:
        raise RuntimeError("Client OpenAI non inizializzato. Chiave API mancante.")

    # Prepare field information for AI analysis
    page_fields_info = []
    for field in req.pageFields:
        field_info = {
            "name": field.get("name", ""),
            "type": field.get("type", ""),
            "label": field.get("label", ""),
            "purpose": field.get("purpose", ""),
            "context": field.get("context", ""),
            "options": field.get("options", []),
        }
        page_fields_info.append(field_info)

    # Combine all report content into a single comprehensive text
    full_report_content = ""
    patient_info = ""

    # Extract patient information first
    if "patient" in req.reportData and isinstance(req.reportData["patient"], dict):
        patient_data = req.reportData["patient"]
        patient_parts = []
        for key, value in patient_data.items():
            if value:
                patient_parts.append(f"{key}: {value}")
        patient_info = "INFORMAZIONI PAZIENTE:\n" + "\n".join(patient_parts) + "\n\n"

    # Combine all text content from the report
    content_parts = []

    # Add the main content if available
    if "content" in req.reportData and isinstance(req.reportData["content"], str):
        content_parts.append(req.reportData["content"])

    # Add all other string fields (sections)
    for key, value in req.reportData.items():
        if (
            key not in ["content", "patient", "visitType", "visitDate"]
            and isinstance(value, str)
            and value.strip()
        ):
            content_parts.append(f"{key.upper()}:\n{value}")

    # Combine everything
    full_report_content = (
        patient_info + "\n\nCONTENUTO REFERTO:\n" + "\n\n".join(content_parts)
    )

    # Note: We have all the data we need in full_report_content

    prompt = f"""You are an AI expert in medical form field mapping. Your task is to intelligently extract and map relevant information from a medical report to web form fields.

FORM FIELDS AVAILABLE ON PAGE:
{json.dumps(page_fields_info, indent=2)}

COMPLETE MEDICAL REPORT CONTENT:
{full_report_content}

Your task is to:
1. Analyze the complete medical report content
2. Extract relevant information for each form field
3. Map the most appropriate content to each field

For each form field, analyze:
- Field name and purpose (e.g., 'anamnesi_familiare' = family history)
- What information from the report would be most relevant
- Extract and adapt the content appropriately

Guidelines:
- Extract relevant portions from the full report content
- Adapt content length to field type (short for inputs, longer for textareas)
- Focus on medical relevance and accuracy
- Only create mappings with confidence >= 70
- For patient info fields, use patient data; for medical fields, use report content

For each mapping, provide:
- field: The exact form field object from the page
- dataKey: A descriptive key for what data you're extracting
- value: The actual extracted/adapted content to fill
- confidence: Score from 0-100 indicating mapping confidence
- reasoning: Brief explanation of the extraction/mapping logic

Return your response as a JSON object with this structure:
{{
    "mappings": [
        {{
            "field": {{ /* exact field object from page */ }},
            "dataKey": "extracted_content_description",
            "value": "actual extracted content to fill in the field",
            "confidence": 85,
            "reasoning": "Extracted family history information from anamnesi section for anamnesi_familiare field"
        }}
    ]
}}
"""

    try:
        # Handle different parameter names for different models
        completion_params = {
            "model": _DEFAULT_MODEL,
            "messages": [{"role": "user", "content": prompt}],
        }

        # GPT-5 doesn't support custom temperature, only default (1)
        if "gpt-5" not in _DEFAULT_MODEL.lower():
            completion_params["temperature"] = 0.3

        # GPT-5 and newer models use max_completion_tokens instead of max_tokens
        if "gpt-5" in _DEFAULT_MODEL.lower():
            completion_params["max_completion_tokens"] = 2000
        else:
            completion_params["max_tokens"] = 2000

        response = client.chat.completions.create(**completion_params)

        # Calcola e logga il costo
        if hasattr(response, "usage") and response.usage:
            input_tokens = response.usage.prompt_tokens
            output_tokens = response.usage.completion_tokens
            cost = _calculate_text_cost(_DEFAULT_MODEL, input_tokens, output_tokens)

            _log_operation_cost(
                "Mappatura Campi AI",
                _DEFAULT_MODEL,
                cost,
                {
                    "Input tokens": input_tokens,
                    "Output tokens": output_tokens,
                    "Total tokens": response.usage.total_tokens,
                    "Campi analizzati": len(req.pageFields),
                },
            )

        result_text = response.choices[0].message.content.strip()

        # Try to parse the JSON response
        try:
            result = json.loads(result_text)
            return result
        except json.JSONDecodeError:
            # If parsing fails, try to extract JSON from the response
            import re

            json_match = re.search(r"\{.*\}", result_text, re.DOTALL)
            if json_match:
                result = json.loads(json_match.group())
                return result
            else:
                # Fallback: return empty mappings
                _log_event(logging.WARNING, "field_mapping_response_parse_failed")
                return {"mappings": []}

    except Exception as e:
        _log_exception("field_mapping_failed", e)
        return {"mappings": []}


@app.get("/")
@app.get("/api")
def root() -> Dict[str, Any]:
    return {"status": "ok"}


@app.get("/auth/me")
@app.get("/api/auth/me")
def auth_me(
    identity: Optional[CurrentIdentity] = Depends(get_current_identity),
) -> Dict[str, Any]:
    if identity is None:
        return {"authenticated": False}
    return {
        "authenticated": True,
        "user_id": str(identity.user_id),
        "account_id": str(identity.account_id),
        "issuer": identity.issuer,
        "subject": identity.subject,
        "email": identity.email,
        "display_name": identity.display_name,
    }


@app.get("/health")
@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    """Cheap process liveness check with no external dependencies."""
    return {
        "status": "healthy",
        "service": "ReportAId Backend",
        "version": "0.1.0",
        "timestamp": time.time(),
        "root_path": os.getenv("API_PREFIX", ""),
    }


@app.get("/ready")
@app.get("/api/ready")
def readiness_check(response: Response) -> Dict[str, Any]:
    """Report whether configured runtime dependencies can serve traffic."""
    checks = readiness_registry.evaluate()
    is_ready = all(result == "ready" for result in checks.values())
    if not is_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {
        "status": "ready" if is_ready else "not_ready",
        "service": "ReportAId Backend",
        "version": "0.1.0",
        "checks": checks,
    }
