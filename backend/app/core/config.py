from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DEFAULT_SQLITE_PATH = (BASE_DIR / "kuralmozhi_demo.db").as_posix()


def _normalize_database_url(raw_url: str) -> str:
    cleaned = raw_url.strip()
    if not cleaned:
        return f"sqlite:///{DEFAULT_SQLITE_PATH}"
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg2://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg2://" + cleaned[len("postgresql://"):]
    return cleaned


@dataclass(frozen=True)
class Settings:
    app_name: str = "KURALMOZHI — Universal Voice-First AI Business OS"
    version: str = "2.0.0"
    database_url: str = _normalize_database_url(
        os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_SQLITE_PATH}")
    )
    llm_provider: str = os.getenv("LLM_PROVIDER", "deterministic")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "llama3.1")
    azure_speech_key: str = os.getenv("AZURE_SPEECH_KEY", "")
    azure_speech_region: str = os.getenv("AZURE_SPEECH_REGION", "")
    secret_key: str = os.getenv("KURALMOZHI_SECRET_KEY", "kuralmozhi-dev-session-secret")
    cors_origins: str = os.getenv(
        "KURALMOZHI_CORS_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173",
    )
    cors_origin_regex: str = os.getenv("KURALMOZHI_CORS_ORIGIN_REGEX", "")
    whisper_model_size: str = os.getenv("WHISPER_MODEL_SIZE", "tiny")
    whisper_device: str = os.getenv("WHISPER_DEVICE", "cpu")


settings = Settings()
