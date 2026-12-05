"""Apple Silicon (MLX) transcription backend.

Optional: install the `mlx` extra to enable it. Everything here degrades to a
clear error message when lightning-whisper-mlx is not installed, so the service
still runs on CPU/CUDA with faster-whisper alone.
"""

import logging

try:
    from lightning_whisper_mlx.lightning import (
        LightningWhisperMLX as LightningWhisperMLX_original,
    )
    from lightning_whisper_mlx.transcribe import transcribe_audio

    LIGHTNING_WHISPER_AVAILABLE = True
except ImportError:
    LIGHTNING_WHISPER_AVAILABLE = False
    LightningWhisperMLX_original = None
    transcribe_audio = None


def _is_apple_silicon() -> bool:
    """Check for MPS without making torch a hard dependency of this service."""
    try:
        import torch

        return torch.backends.mps.is_available()
    except ImportError:
        import platform

        return platform.system() == "Darwin" and platform.machine() == "arm64"


if LIGHTNING_WHISPER_AVAILABLE:

    class MyLightningWhisperMLX(LightningWhisperMLX_original):
        def transcribe(
            self,
            audio_path,
            language=None,
            initial_prompt=None,
            beam_size=None,
            temperature=None,
            hallucination_silence_threshold=None,
            repetition_penalty=None,
            no_speech_threshold=None,
        ):
            return transcribe_audio(
                audio_path,
                path_or_hf_repo=f"./mlx_models/{self.name}",
                language=language,
                batch_size=self.batch_size,
                initial_prompt=initial_prompt,
                temperature=temperature,
                hallucination_silence_threshold=hallucination_silence_threshold,
                no_speech_threshold=no_speech_threshold,
            )

else:

    class MyLightningWhisperMLX:
        """Stand-in that explains why MLX is unavailable.

        It accepts the same constructor keywords as the real class so that
        selecting this backend fails with a useful message rather than a
        TypeError about unexpected arguments.
        """

        def __init__(self, *args, **kwargs):
            self.name = kwargs.get("model")
            self.batch_size = kwargs.get("batch_size")

        def transcribe(self, *args, **kwargs):
            if _is_apple_silicon():
                raise ModuleNotFoundError(
                    "Install the mlx extra to use the lightning_whisper backend: "
                    "uv sync --extra mlx"
                )
            logging.warning(
                "lightning_whisper requires Apple Silicon; use faster_whisper instead"
            )
            return None
