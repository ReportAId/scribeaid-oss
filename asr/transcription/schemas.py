from dataclasses import dataclass
from typing import Optional, Union, List, Dict, Any
from enum import Enum



@dataclass
class TranscriptionConfig:
    """Configuration for transcription parameters."""
    language: Optional[str] = None
    initial_prompt: Optional[str] = None
    beam_size: Optional[int] = None
    temperature: Optional[Union[float, List[float]]] = None
    hallucination_silence_threshold: Optional[float] = None
    repetition_penalty: Optional[float] = None
    no_speech_threshold: Optional[float] = None


@dataclass
class TranscriptionResult:
    """Result of transcription containing text and metadata."""
    text: str
    metadata: Dict[str, Any]
    
    
class DeviceType(Enum):
    """Supported device types."""
    CUDA = "cuda"
    MPS = "mps" 
    CPU = "cpu"


class ModelType(Enum):
    """Available model types."""
    FASTER_WHISPER = "faster_whisper"
    LIGHTNING_WHISPER = "lightning_whisper"
