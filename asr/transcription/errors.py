class TranscriptionError(Exception):
    """Base exception for transcription errors."""
    pass


class ModelLoadError(TranscriptionError):
    """Error loading transcription model."""
    pass


class InvalidAudioError(TranscriptionError):
    """Error with audio input."""
    pass


class TranscriptionProcessError(TranscriptionError):
    """Error during transcription process."""
    pass
