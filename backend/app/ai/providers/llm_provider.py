from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

from app.core.config import settings


class LLMProvider(ABC):
    provider_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        raise NotImplementedError

    @abstractmethod
    def describe(self) -> Dict[str, Any]:
        raise NotImplementedError


class DeterministicFallbackProvider(LLMProvider):
    provider_name = "deterministic"

    def is_configured(self) -> bool:
        return True

    def describe(self) -> Dict[str, Any]:
        return {"provider": self.provider_name, "ready": True, "requires_api_key": False}


class GeminiProvider(LLMProvider):
    provider_name = "gemini"

    def is_configured(self) -> bool:
        return bool(settings.gemini_api_key)

    def describe(self) -> Dict[str, Any]:
        return {"provider": self.provider_name, "ready": self.is_configured(), "requires_api_key": True}


class OpenAIProvider(LLMProvider):
    provider_name = "openai"

    def is_configured(self) -> bool:
        return bool(settings.openai_api_key)

    def describe(self) -> Dict[str, Any]:
        return {"provider": self.provider_name, "ready": self.is_configured(), "requires_api_key": True}


class OllamaProvider(LLMProvider):
    provider_name = "ollama"

    def is_configured(self) -> bool:
        return bool(settings.ollama_base_url)

    def describe(self) -> Dict[str, Any]:
        return {
            "provider": self.provider_name,
            "ready": self.is_configured(),
            "base_url": settings.ollama_base_url,
            "model": settings.ollama_model,
        }


def get_active_llm_provider(requested: Optional[str] = None) -> LLMProvider:
    choice = (requested or settings.llm_provider or "deterministic").lower()
    mapping = {
        "gemini": GeminiProvider(),
        "openai": OpenAIProvider(),
        "ollama": OllamaProvider(),
        "deterministic": DeterministicFallbackProvider(),
    }
    prov = mapping.get(choice, DeterministicFallbackProvider())
    if not prov.is_configured():
        return DeterministicFallbackProvider()
    return prov
