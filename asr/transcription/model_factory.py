import logging
from typing import Dict, List, Optional, Union

from .lightning_mlx import LIGHTNING_WHISPER_AVAILABLE
from .models import BaseTranscriptionModel, FasterWhisperModel, LightningWhisperModel
from .schemas import DeviceType, ModelType

logger = logging.getLogger(__name__)

# The default is our Italian clinical model. Any CTranslate2 Whisper build works.
DEFAULT_FASTER_WHISPER_MODEL = "ReportAId/medwhisper-large-v3-ita-ct2"


def detect_device() -> DeviceType:
    """Pick the best available device.

    torch is optional here — faster-whisper runs on CTranslate2 — so fall back to
    a platform check when it is not installed.
    """
    try:
        import torch

        if torch.cuda.is_available():
            return DeviceType.CUDA
        if torch.backends.mps.is_available():
            return DeviceType.MPS
        return DeviceType.CPU
    except ImportError:
        import platform

        if platform.system() == "Darwin" and platform.machine() == "arm64":
            return DeviceType.MPS
        return DeviceType.CPU




class ModelSelectionStrategy:
    """Strategy for automatic model selection based on device."""
    
    @staticmethod
    def get_preferred_model(device: DeviceType, user_preference: Optional[ModelType] = None) -> ModelType:
        """
        Get the preferred model for a given device.
        
        Args:
            device: Available device type
            user_preference: Optional user preference override
            
        Returns:
            Recommended model type
        """
        if user_preference:
            logger.info(f"Using user preference: {user_preference.value}")
            return user_preference

        # Default recommendations
        if device in (DeviceType.CUDA, DeviceType.CPU):
            return ModelType.FASTER_WHISPER

        # MPS: LightningWhisper is faster on Apple Silicon, but it is an optional
        # extra. Auto-selection must never pick a backend that is not installed,
        # otherwise the default install fails on exactly the machines it targets.
        if LIGHTNING_WHISPER_AVAILABLE:
            return ModelType.LIGHTNING_WHISPER
        logger.info(
            "MLX backend not installed, using faster_whisper on MPS "
            "(install the mlx extra for the faster Apple Silicon path)"
        )
        return ModelType.FASTER_WHISPER


class ModelConfiguration:
    """Configuration for model creation."""
    
    def __init__(
        self,
        faster_whisper_model: str = DEFAULT_FASTER_WHISPER_MODEL,
        lightning_whisper_model: str = "large-v3",
        lightning_batch_size: int = 12,
        model_configs: Optional[Dict[str, Dict]] = None
    ):
        self.faster_whisper_model = faster_whisper_model
        self.lightning_whisper_model = lightning_whisper_model
        self.lightning_batch_size = lightning_batch_size
        self.model_configs = model_configs or {}


class TranscriptionModelFactory:
    """
    Factory for creating transcription models.
    
    Handles automatic device detection and model selection with user override capabilities.
    """
    
    def __init__(self, config: Optional[ModelConfiguration] = None):
        """
        Initialize the factory.
        
        Args:
            config: Model configuration, uses defaults if None
        """
        self.config = config or ModelConfiguration()
        self.device = self._detect_device()
        self._last_created_model: Optional[str] = None
        
        logger.info(f"TranscriptionModelFactory initialized with device: {self.device.value}")
    
    def _detect_device(self) -> DeviceType:
        """Detect the best available device."""
        return detect_device()
    
    def create_model(
        self, 
        model_type: Optional[Union[ModelType, str]] = None,
        force_device_check: bool = True
    ) -> BaseTranscriptionModel:
        """
        Create a transcription model instance.
        
        Args:
            model_type: Specific model type to create, auto-selects if None
            force_device_check: Whether to check device compatibility
            
        Returns:
            Configured transcription model instance
            
        Raises:
            ValueError: If model type is invalid or incompatible
        """
        # Handle string input
        if isinstance(model_type, str):
            try:
                model_type = ModelType(model_type)
            except ValueError:
                available = [t.value for t in ModelType]
                raise ValueError(f"Invalid model type '{model_type}'. Available: {available}")
        
        # Auto-select if not specified
        if model_type is None:
            model_type = ModelSelectionStrategy.get_preferred_model(self.device)
            logger.info(f"Auto-selected model: {model_type.value} for device: {self.device.value}")
        
        # Warn about potentially suboptimal combinations
        if force_device_check:
            self._warn_device_compatibility(model_type)
        
        # Create the model
        model_instance = self._create_model_instance(model_type)
        self._last_created_model = model_type.value
        
        logger.info(f"Created {model_type.value} model successfully")
        return model_instance
    
    def _warn_device_compatibility(self, model_type: ModelType) -> None:
        """Warn about potentially suboptimal device/model combinations."""
        if (
            self.device == DeviceType.MPS
            and model_type == ModelType.FASTER_WHISPER
            and LIGHTNING_WHISPER_AVAILABLE
        ):
            logger.warning(
                "Using FasterWhisper on MPS device may not be optimal. "
                "Consider using LightningWhisper for better performance on Apple Silicon."
            )
        elif (self.device == DeviceType.CUDA and model_type == ModelType.LIGHTNING_WHISPER):
            logger.warning(
                "LightningWhisper is optimized for Apple Silicon. "
                "FasterWhisper might perform better on CUDA."
            )
    
    def _create_model_instance(self, model_type: ModelType) -> BaseTranscriptionModel:
        """Create the actual model instance."""
        model_config = self.config.model_configs.get(model_type.value, {})
        
        if model_type == ModelType.FASTER_WHISPER:
            return FasterWhisperModel(
                model_name=self.config.faster_whisper_model,
                model_config=model_config
            )
        elif model_type == ModelType.LIGHTNING_WHISPER:
            return LightningWhisperModel(
                model_name=self.config.lightning_whisper_model,
                batch_size=self.config.lightning_batch_size,
                model_config=model_config
            )
        else:
            raise ValueError(f"Unknown model type: {model_type}")
    
    
    def get_available_models(self) -> List[str]:
        """Get list of available model types."""
        return [model.value for model in ModelType]
    
    
    def get_device_info(self) -> Dict[str, str]:
        """Get information about the detected device."""
        return {
            "device": self.device.value,
            "cuda_available": str(self.device is DeviceType.CUDA),
            "mps_available": str(self.device is DeviceType.MPS),
            "recommended_model": ModelSelectionStrategy.get_preferred_model(self.device).value
        }
    
    def get_last_created_model(self) -> Optional[str]:
        """Get the type of the last created model."""
        return self._last_created_model


# Convenience function for simple usage
def create_transcription_model(
    model_type: Optional[str] = None,
    config: Optional[ModelConfiguration] = None
) -> BaseTranscriptionModel:
    """
    Convenience function to create a transcription model.
    
    Args:
        model_type: Model type to create (auto-selects if None)
        config: Model configuration
        
    Returns:
        Configured transcription model
    """
    factory = TranscriptionModelFactory(config)
    return factory.create_model(model_type)
