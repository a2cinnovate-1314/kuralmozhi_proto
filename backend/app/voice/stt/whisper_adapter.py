from __future__ import annotations

import os
import tempfile
import time
from typing import Any, Dict

from app.core.config import settings


class FasterWhisperAdapter:
    """
    Optional backend speech recognition adapter powered by Faster-Whisper.
    If faster-whisper is not installed on the server, clearly reports unavailable
    so clients use Browser Web Speech Recognition fallback.
    """

    def __init__(self) -> None:
        self._model = None

    def is_available(self) -> bool:
        try:
            import faster_whisper  # noqa: F401
            return True
        except ImportError:
            return False

    def _get_model(self):
        if self._model is None:
            from faster_whisper import WhisperModel  # type: ignore

            self._model = WhisperModel(
                settings.whisper_model_size,
                device=settings.whisper_device,
                compute_type="int8" if settings.whisper_device == "cpu" else "float16",
            )
        return self._model

    def transcribe_bytes(self, audio_bytes: bytes, language: str = "ta") -> Dict[str, Any]:
        if not self.is_available():
            return {
                "available": False,
                "transcript": "",
                "detail": "faster-whisper is not installed on this backend. Using browser SpeechRecognition fallback.",
            }
        started = time.perf_counter()
        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        try:
            model = self._get_model()
            lang_hint = "ta" if language == "ta" else "en"
            segments, info = model.transcribe(tmp_path, language=lang_hint, vad_filter=True)
            text = " ".join(seg.text.strip() for seg in segments).strip()
            latency_ms = round((time.perf_counter() - started) * 1000, 1)
            return {
                "available": True,
                "transcript": text,
                "language": info.language,
                "latency_ms": latency_ms,
            }
        finally:
            try:
                os.remove(tmp_path)
            except OSError:
                pass


whisper_adapter = FasterWhisperAdapter()
