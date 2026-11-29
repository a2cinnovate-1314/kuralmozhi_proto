"""
Reusable Neural TTS Provider Architecture for KURALMOZHI.

Providers:
1. EdgeTTSProvider (Initial development & demonstration using Microsoft Neural voices:
   ta-IN-PallaviNeural and en-IN-NeerjaNeural).
2. AzureSpeechTTSProvider (Official Azure Cognitive Services Speech SDK adapter
   for production deployments; reads AZURE_SPEECH_KEY and AZURE_SPEECH_REGION
   strictly from server environment variables).
"""

from __future__ import annotations

import hashlib
import os
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Dict, List, Optional


@dataclass(frozen=True)
class VoiceDescriptor:
    id: str
    name: str
    locale: str
    gender: str
    provider: str
    description: str


SUPPORTED_FEMALE_VOICES: List[VoiceDescriptor] = [
    VoiceDescriptor(
        id="ta-IN-PallaviNeural",
        name="Pallavi (Tamil Female Neural)",
        locale="ta-IN",
        gender="Female",
        provider="edge-tts",
        description="Warm, natural Tamil & Tanglish female companion voice",
    ),
    VoiceDescriptor(
        id="en-IN-NeerjaNeural",
        name="Neerja (Indian English Female Neural)",
        locale="en-IN",
        gender="Female",
        provider="edge-tts",
        description="Clear, friendly Indian English female business voice",
    ),
    VoiceDescriptor(
        id="en-IN-NeerjaExpressiveNeural",
        name="Neerja Expressive (Indian English Female)",
        locale="en-IN",
        gender="Female",
        provider="edge-tts",
        description="Expressive conversational Indian English female voice",
    ),
]


def format_edge_rate(speed: float) -> str:
    """Convert numeric rate (e.g. 0.7 to 1.4) into Edge TTS percentage offset."""
    clamped = max(0.6, min(1.5, speed))
    pct = round((clamped - 1.0) * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


def format_edge_volume(volume: float) -> str:
    """Convert numeric volume (0.1 to 1.0) into Edge TTS percentage offset."""
    clamped = max(0.1, min(1.0, volume))
    pct = round((clamped - 1.0) * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


class TTSProvider(ABC):
    provider_name: str

    @abstractmethod
    async def synthesize(
        self,
        text: str,
        voice_id: str,
        speed: float = 0.96,
        volume: float = 1.0,
    ) -> bytes:
        raise NotImplementedError

    @abstractmethod
    def is_configured(self) -> bool:
        raise NotImplementedError


class EdgeTTSProvider(TTSProvider):
    provider_name = "edge-tts"

    def is_configured(self) -> bool:
        try:
            import edge_tts  # noqa: F401
            return True
        except ImportError:
            return False

    async def synthesize(
        self,
        text: str,
        voice_id: str,
        speed: float = 0.96,
        volume: float = 1.0,
    ) -> bytes:
        import edge_tts

        rate_str = format_edge_rate(speed)
        vol_str = format_edge_volume(volume)
        communicate = edge_tts.Communicate(
            text=text,
            voice=voice_id,
            rate=rate_str,
            volume=vol_str,
        )
        audio_chunks: List[bytes] = []
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                audio_chunks.append(chunk["data"])
        audio_bytes = b"".join(audio_chunks)
        if not audio_bytes:
            raise RuntimeError("Edge TTS returned empty audio stream.")
        return audio_bytes


class AzureSpeechTTSProvider(TTSProvider):
    """
    Production-ready Azure Speech SDK adapter.
    Requires `azure-cognitiveservices-speech` plus server-side env vars:
    AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.
    """

    provider_name = "azure-speech"

    def is_configured(self) -> bool:
        return bool(os.getenv("AZURE_SPEECH_KEY") and os.getenv("AZURE_SPEECH_REGION"))

    async def synthesize(
        self,
        text: str,
        voice_id: str,
        speed: float = 0.96,
        volume: float = 1.0,
    ) -> bytes:
        key = os.getenv("AZURE_SPEECH_KEY")
        region = os.getenv("AZURE_SPEECH_REGION")
        if not key or not region:
            raise RuntimeError(
                "Azure Speech SDK credentials (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION) are not configured."
            )
        try:
            import azure.cognitiveservices.speech as speechsdk  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "azure-cognitiveservices-speech package is not installed on the server."
            ) from exc

        speech_config = speechsdk.SpeechConfig(subscription=key, region=region)
        speech_config.set_speech_synthesis_output_format(
            speechsdk.SpeechSynthesisOutputFormat.Audio16Khz32KBitRateMonoMp3
        )
        synthesizer = speechsdk.SpeechSynthesizer(speech_config=speech_config, audio_config=None)
        rate_str = format_edge_rate(speed)
        escaped = (
            text.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
        )
        ssml = (
            f"<speak version='1.0' xml:lang='ta-IN'>"
            f"<voice name='{voice_id}'>"
            f"<prosody rate='{rate_str}'>{escaped}</prosody>"
            f"</voice></speak>"
        )
        result = synthesizer.speak_ssml_async(ssml).get()
        if result.reason == speechsdk.ResultReason.SynthesizingAudioCompleted:
            return bytes(result.audio_data)
        raise RuntimeError(f"Azure Speech synthesis failed: {result.reason}")


class TTSEngineRouter:
    """Routes synthesis through cache -> active provider (Azure if configured, else Edge TTS)."""

    def __init__(self, max_cache_items: int = 128) -> None:
        self.edge = EdgeTTSProvider()
        self.azure = AzureSpeechTTSProvider()
        self.max_cache_items = max_cache_items
        self._cache: Dict[str, tuple[float, bytes]] = {}

    def active_provider(self) -> TTSProvider:
        if self.azure.is_configured():
            return self.azure
        return self.edge

    def _cache_key(self, text: str, voice_id: str, speed: float, volume: float) -> str:
        raw = f"{voice_id}|{speed:.2f}|{volume:.2f}|{text}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    async def synthesize(
        self,
        text: str,
        voice_id: str,
        speed: float = 0.96,
        volume: float = 1.0,
        cacheable: bool = True,
    ) -> tuple[bytes, str, bool]:
        key = self._cache_key(text, voice_id, speed, volume)
        if cacheable and key in self._cache:
            _, cached_audio = self._cache[key]
            return cached_audio, self.active_provider().provider_name, True

        provider = self.active_provider()
        audio = await provider.synthesize(text=text, voice_id=voice_id, speed=speed, volume=volume)

        if cacheable:
            if len(self._cache) >= self.max_cache_items:
                # Evict oldest entry
                oldest_key = min(self._cache.keys(), key=lambda k: self._cache[k][0])
                self._cache.pop(oldest_key, None)
            self._cache[key] = (time.time(), audio)

        return audio, provider.provider_name, False
