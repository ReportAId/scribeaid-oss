import logging
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict, Optional, Union

import numpy as np
from faster_whisper import WhisperModel

from .lightning_mlx import (
    MyLightningWhisperMLX as LightningWhisperMLX,
    LIGHTNING_WHISPER_AVAILABLE,
)

from .schemas import (
    TranscriptionConfig, 
    TranscriptionResult, 
)

from .errors import (
    TranscriptionError,
    ModelLoadError,
    TranscriptionProcessError
)

logger = logging.getLogger(__name__)





class BaseTranscriptionModel(ABC):
    """Abstract base class for audio transcription models."""
    
    def __init__(self, model_name: str, model_config: Optional[Dict[str, Any]] = None):
        self.model_name = model_name
        self.model_config = model_config or {}
        self._model: Any = None
        
    @property
    def model(self) -> Any:
        """Lazy loading of the model."""
        if self._model is None:
            self._model = self._load_model()
        return self._model
    
    @abstractmethod
    def _load_model(self) -> Any:
        """Load the actual model instance."""
        pass
    
    @abstractmethod
    def model_type(self) -> str:
        """Return the model type identifier."""
        pass
    
    def transcribe(
        self, 
        audio_input: Union[str, Path, np.ndarray], 
        config: Optional[TranscriptionConfig] = None
    ) -> TranscriptionResult:
        """
        Transcribe audio to text.
        
        Args:
            audio_input: Audio file path or numpy array
            config: Transcription configuration
            
        Returns:
            TranscriptionResult with text and metadata
            
        Raises:
            FileNotFoundError: If audio file doesn't exist
            ValueError: If audio input is invalid
            RuntimeError: If transcription fails
        """
        if config is None:
            config = TranscriptionConfig()
            
        if isinstance(audio_input, (str, Path)):
            audio_path = Path(audio_input)
            if not audio_path.exists():
                raise FileNotFoundError(f"Audio file not found: {audio_path}")
        elif not isinstance(audio_input, np.ndarray):
            raise ValueError(f"Invalid audio input type: {type(audio_input)}")
        
        
        logger.info(f"Starting transcription with {self.model_type()} model")
        
        try:
            return self._do_transcribe(audio_input, config)
        except TranscriptionError:
            raise
        except Exception as e:
            logger.error(f"Transcription failed: {e}")
            raise TranscriptionProcessError(f"Transcription failed with {self.model_type()}: {e}") from e
    
    @abstractmethod
    def _do_transcribe(
        self, 
        audio_input: Union[str, Path, np.ndarray], 
        config: TranscriptionConfig
    ) -> TranscriptionResult:
        """Perform the actual transcription."""
        pass


class FasterWhisperModel(BaseTranscriptionModel):
    """FasterWhisper implementation optimized for CUDA/CPU."""
    
    def model_type(self) -> str:
        return "faster_whisper"
    
    def _load_model(self) -> WhisperModel:
        try:
            logger.info(f"Loading FasterWhisper model: {self.model_name}")
            return WhisperModel(self.model_name, **self.model_config)
        except Exception as e:
            raise ModelLoadError(f"Failed to load FasterWhisper model '{self.model_name}': {e}") from e
    
    def _do_transcribe(
        self, 
        audio_input: Union[str, Path, np.ndarray], 
        config: TranscriptionConfig
    ) -> TranscriptionResult:
        
        # Only forward what was actually configured. Passing None explicitly
        # overrides faster-whisper's own defaults, which then fail on comparisons
        # such as `repetition_penalty > 1`.
        options = {
            "language": config.language,
            "initial_prompt": config.initial_prompt,
            "beam_size": config.beam_size,
            "temperature": config.temperature,
            "hallucination_silence_threshold": config.hallucination_silence_threshold,
            "repetition_penalty": config.repetition_penalty,
            "no_speech_threshold": config.no_speech_threshold,
        }
        options = {k: v for k, v in options.items() if v is not None}

        segments, info = self.model.transcribe(
            str(audio_input) if isinstance(audio_input, Path) else audio_input,
            **options,
        )
        text = ""
        for segment in segments:
            text += segment.text

        # info is a faster-whisper TranscriptionInfo; pick out the JSON-friendly
        # fields rather than returning the whole object, which the declared
        # Dict[str, Any] type does not describe and which will not serialise.
        metadata = {
            "language": info.language,
            "language_probability": info.language_probability,
            "duration": info.duration,
        }
        return TranscriptionResult(text=text, metadata=metadata)


class LightningWhisperModel(BaseTranscriptionModel):
    """LightningWhisper implementation optimized for Apple Silicon."""
    
    def __init__(self, model_name: str, batch_size: int = 12, model_config: Optional[Dict[str, Any]] = None):
        super().__init__(model_name, model_config)
        self.batch_size = batch_size
    
    def model_type(self) -> str:
        return "lightning_whisper"
    
    def _load_model(self) -> LightningWhisperMLX:
        logger.info(f"Loading LightningWhisper model: {self.model_name}")
        return LightningWhisperMLX(
            model=self.model_name, 
            batch_size=self.batch_size,
            **self.model_config
        )
    
    def _do_transcribe(
        self, 
        audio_input: Union[str, Path, np.ndarray], 
        config: TranscriptionConfig
    ) -> TranscriptionResult:
        
        if LIGHTNING_WHISPER_AVAILABLE:
            result = self.model.transcribe(
                str(audio_input) if isinstance(audio_input, Path) else audio_input,
                language=config.language,
                initial_prompt=config.initial_prompt,
                beam_size=config.beam_size,
                temperature=config.temperature,
                hallucination_silence_threshold=config.hallucination_silence_threshold,
                repetition_penalty=config.repetition_penalty,
                no_speech_threshold=config.no_speech_threshold
            )
            
            text = "".join(result["text"])
            
            metadata = {k: v for k, v in result.items() if k != "text"}
            
            return TranscriptionResult(text=text, metadata=metadata)
        
        
        return TranscriptionResult(text="", metadata={})