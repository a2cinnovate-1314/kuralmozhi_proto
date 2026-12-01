"""
KURALMOZHI FastAPI Application Entrypoint.
Serves:
- /api/v1/* (Authoritative SQLite/PostgreSQL REST APIs, Central AI Agent, Tool Registry, STT/TTS)
- /api/voice/* (Compatible Neural TTS endpoints for frontend TTSCoordinator)
- /docs (Swagger OpenAPI documentation)
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from dataclasses import asdict
import logging
import time
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.exc import OperationalError

from app.api.v1.router import api_v1
from app.core.config import settings
from app.database.seed import ensure_demo_seeded
from app.database.session import Base, SessionLocal, engine
import app.models.business_models  # noqa: F401
from tts_providers import SUPPORTED_FEMALE_VOICES, TTSEngineRouter

logger = logging.getLogger("kuralmozhi.startup")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    max_attempts = 3
    for attempt in range(1, max_attempts + 1):
        try:
            Base.metadata.create_all(bind=engine)
            with SessionLocal() as db:
                ensure_demo_seeded(db)
            logger.info("Database initialized and demo data verified.")
            break
        except OperationalError as exc:
            logger.warning(
                "Database startup attempt %d/%d failed: %s",
                attempt,
                max_attempts,
                exc,
            )
            if attempt == max_attempts:
                logger.exception("Database unavailable after retries during startup.")
                raise
            time.sleep(1.5)
        except Exception:
            logger.exception("Unexpected error during application startup.")
            raise
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description="Universal Voice-First AI Business Operating System API",
    lifespan=lifespan,
)

def _normalize_cors_origins(raw: str) -> list[str]:
    origins: list[str] = []
    for item in raw.split(","):
        val = item.strip().rstrip("/")
        if not val:
            continue
        if "://" not in val:
            val = f"https://{val}"
        origins.append(val)
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_normalize_cors_origins(settings.cors_origins),
    allow_origin_regex=settings.cors_origin_regex.strip() or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_v1)

# Mount compatible /api/voice/* endpoints
router = TTSEngineRouter(max_cache_items=160)
ALLOWED_VOICE_IDS = {v.id for v in SUPPORTED_FEMALE_VOICES}


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    language: Literal["ta", "tanglish", "en"] = "ta"
    voice_id: Optional[str] = None
    speed: float = Field(default=0.96, ge=0.6, le=1.5)
    volume: float = Field(default=1.0, ge=0.1, le=1.0)
    cacheable: bool = True


@app.get("/api/voice/health", tags=["Voice"])
async def voice_health():
    provider = router.active_provider()
    return {
        "status": "ok" if provider.is_configured() else "degraded",
        "provider": provider.provider_name,
        "azure_configured": router.azure.is_configured(),
        "edge_tts_available": router.edge.is_configured(),
        "default_tamil_voice": "ta-IN-PallaviNeural",
        "default_english_voice": "en-IN-NeerjaNeural",
    }


@app.get("/api/voice/available", tags=["Voice"])
async def voice_available():
    provider = router.active_provider()
    return {
        "provider": provider.provider_name,
        "default_voice_id": "ta-IN-PallaviNeural",
        "voices": [asdict(v) for v in SUPPORTED_FEMALE_VOICES],
    }


@app.post("/api/voice/synthesize", tags=["Voice"])
async def voice_synthesize(req: SynthesizeRequest):
    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text must not be empty.")
    voice_id = (
        req.voice_id
        if req.voice_id in ALLOWED_VOICE_IDS
        else ("en-IN-NeerjaNeural" if req.language == "en" else "ta-IN-PallaviNeural")
    )
    try:
        audio_bytes, provider_name, cache_hit = await router.synthesize(
            text=clean_text,
            voice_id=voice_id,
            speed=req.speed,
            volume=req.volume,
            cacheable=req.cacheable,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Neural TTS synthesis failed: {exc}") from exc

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "X-KuralMozhi-Voice": voice_id,
            "X-KuralMozhi-Provider": provider_name,
            "X-KuralMozhi-Cache": "HIT" if cache_hit else "MISS",
            "Cache-Control": "no-store",
        },
    )
