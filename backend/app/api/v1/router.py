from __future__ import annotations

import json
import time
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.agent.orchestrator import CentralAIAgent
from app.ai.providers.llm_provider import get_active_llm_provider
from app.ai.tools.registry import list_tools_as_dicts
from app.database.seed import create_fresh_demo_snapshot, ensure_demo_seeded
from app.database.session import get_db
from app.repositories.business_repo import SQLBusinessRepository
from app.security.auth import issue_session_token, rate_limiter, verify_session_token
from app.services.business_engine import (
    calculate_gst,
    calculate_profit_and_loss,
    compute_dashboard_metrics,
    execute_adjust_stock,
    execute_confirm_sale,
    execute_party_payment,
    execute_record_expense,
)
from app.voice.stt.whisper_adapter import whisper_adapter
from tts_providers import SUPPORTED_FEMALE_VOICES, TTSEngineRouter

api_v1 = APIRouter(prefix="/api/v1")
tts_router = TTSEngineRouter(max_cache_items=160)
ALLOWED_VOICES = {v.id for v in SUPPORTED_FEMALE_VOICES}


def _guard(request: Request):
    ip = request.client.host if request.client else "local"
    rate_limiter.check(ip)


class AuthLoginRequest(BaseModel):
    business_id: str = "demo_retail"
    actor_name: str = "Rajesh Kumar"
    role: str = "Owner"


class AssistantChatRequest(BaseModel):
    business_id: str
    session_id: str = "default"
    text: str = Field(..., min_length=1, max_length=1000)
    actor_role: str = "Owner"


class AssistantConfirmRequest(BaseModel):
    business_id: str
    session_id: str = "default"
    token: str
    actor_role: str = "Owner"


class AssistantCancelRequest(BaseModel):
    business_id: str
    session_id: str = "default"
    token: Optional[str] = None


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    language: Literal["ta", "tanglish", "en"] = "ta"
    voice_id: Optional[str] = None
    speed: float = Field(default=0.96, ge=0.6, le=1.5)
    volume: float = Field(default=1.0, ge=0.1, le=1.0)
    cacheable: bool = True


class SnapshotPayload(BaseModel):
    profile: Dict[str, Any]
    catalog: List[Dict[str, Any]] = []
    customers: List[Dict[str, Any]] = []
    suppliers: List[Dict[str, Any]] = []
    sales: List[Dict[str, Any]] = []
    quotations: List[Dict[str, Any]] = []
    purchases: List[Dict[str, Any]] = []
    stockMovements: List[Dict[str, Any]] = []
    payments: List[Dict[str, Any]] = []
    incomes: List[Dict[str, Any]] = []
    expenses: List[Dict[str, Any]] = []
    journalEntries: List[Dict[str, Any]] = []
    cashBankAccounts: List[Dict[str, Any]] = []
    cashBankTransactions: List[Dict[str, Any]] = []
    staff: List[Dict[str, Any]] = []
    reminders: List[Dict[str, Any]] = []
    auditLogs: List[Dict[str, Any]] = []


def _require_snap(db: Session, business_id: str) -> Dict[str, Any]:
    ensure_demo_seeded(db)
    repo = SQLBusinessRepository(db)
    snap = repo.get_snapshot(business_id)
    if not snap:
        raise HTTPException(status_code=404, detail=f"Business '{business_id}' not found.")
    return snap


# --- Health & Auth ---
@api_v1.get("/health", tags=["System"])
def system_health(db: Session = Depends(get_db)):
    ensure_demo_seeded(db)
    repo = SQLBusinessRepository(db)
    return {
        "status": "ok",
        "database": "connected",
        "businesses_count": len(repo.list_business_ids()),
        "llm_provider": get_active_llm_provider().describe(),
        "tts_provider": tts_router.active_provider().provider_name,
        "faster_whisper_available": whisper_adapter.is_available(),
    }


@api_v1.post("/auth/session", tags=["Auth"])
def auth_session(req: AuthLoginRequest):
    token = issue_session_token(req.business_id, req.actor_name, req.role)
    return {"token": token, "business_id": req.business_id, "actor_name": req.actor_name, "role": req.role}


@api_v1.get("/auth/verify", tags=["Auth"])
def auth_verify(authorization: Optional[str] = Header(default=None)):
    raw = authorization.replace("Bearer ", "").strip() if authorization else ""
    parsed = verify_session_token(raw)
    if not parsed:
        raise HTTPException(status_code=401, detail="Invalid or missing session token.")
    return {"valid": True, **parsed}


# --- Businesses & Repository Sync ---
@api_v1.get("/businesses", tags=["Businesses"])
def list_businesses(request: Request, db: Session = Depends(get_db)):
    _guard(request)
    ensure_demo_seeded(db)
    return SQLBusinessRepository(db).list_snapshots()


@api_v1.get("/businesses/{business_id}", tags=["Businesses"])
def get_business(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)


@api_v1.post("/businesses", tags=["Businesses"])
def create_business(payload: SnapshotPayload, db: Session = Depends(get_db)):
    repo = SQLBusinessRepository(db)
    snap = payload.model_dump()
    repo.save_snapshot(snap, commit=True)
    return {"status": "created", "id": snap["profile"]["id"]}


@api_v1.put("/businesses/{business_id}", tags=["Businesses"])
def update_business(business_id: str, payload: SnapshotPayload, db: Session = Depends(get_db)):
    snap = payload.model_dump()
    if snap["profile"]["id"] != business_id:
        raise HTTPException(status_code=400, detail="Business ID mismatch.")
    SQLBusinessRepository(db).save_snapshot(snap, commit=True)
    return {"status": "saved", "id": business_id}


@api_v1.post("/businesses/{business_id}/reset-demo", tags=["Businesses"])
def reset_demo_business(business_id: str, db: Session = Depends(get_db)):
    fresh = create_fresh_demo_snapshot(business_id)
    SQLBusinessRepository(db).save_snapshot(fresh, commit=True)
    return fresh


# --- Module REST Endpoints (all sharing the single authoritative DB) ---
@api_v1.get("/dashboard/{business_id}", tags=["Dashboard"])
def get_dashboard(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return compute_dashboard_metrics(snap)


@api_v1.get("/products/{business_id}", tags=["Catalog"])
def get_products(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return [c for c in snap["catalog"] if c["kind"] == "product"]


@api_v1.get("/services/{business_id}", tags=["Catalog"])
def get_services(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return [c for c in snap["catalog"] if c["kind"] == "service"]


@api_v1.get("/invoices/{business_id}", tags=["Sales & Billing"])
def get_invoices(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["sales"]


@api_v1.post("/invoices/{business_id}", tags=["Sales & Billing"])
def create_invoice(business_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    try:
        inv = execute_confirm_sale(snap, payload, channel="ui")
        SQLBusinessRepository(db).save_snapshot(snap, commit=True)
        return {"invoice": inv, "snapshot": snap}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@api_v1.get("/purchases/{business_id}", tags=["Purchases"])
def get_purchases(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["purchases"]


@api_v1.get("/inventory/{business_id}", tags=["Inventory"])
def get_inventory(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return {
        "items": [c for c in snap["catalog"] if c.get("trackInventory")],
        "movements": snap["stockMovements"],
    }


@api_v1.post("/inventory/{business_id}/adjust", tags=["Inventory"])
def adjust_inventory(business_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    try:
        res = execute_adjust_stock(snap, payload, channel="ui")
        SQLBusinessRepository(db).save_snapshot(snap, commit=True)
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@api_v1.get("/customers/{business_id}", tags=["Customers"])
def get_customers(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["customers"]


@api_v1.get("/suppliers/{business_id}", tags=["Suppliers"])
def get_suppliers(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["suppliers"]


@api_v1.get("/payments/{business_id}", tags=["Finance"])
def get_payments(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["payments"]


@api_v1.post("/payments/{business_id}", tags=["Finance"])
def record_payment(business_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    try:
        res = execute_party_payment(snap, payload, channel="ui")
        SQLBusinessRepository(db).save_snapshot(snap, commit=True)
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@api_v1.get("/income/{business_id}", tags=["Finance"])
def get_income(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["incomes"]


@api_v1.get("/expenses/{business_id}", tags=["Finance"])
def get_expenses(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["expenses"]


@api_v1.post("/expenses/{business_id}", tags=["Finance"])
def create_expense(business_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    try:
        exp = execute_record_expense(snap, payload, channel="ui")
        SQLBusinessRepository(db).save_snapshot(snap, commit=True)
        return exp
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@api_v1.get("/accounts/{business_id}", tags=["Accounts & Ledger"])
def get_accounts(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return {
        "cashBankAccounts": snap["cashBankAccounts"],
        "cashBankTransactions": snap["cashBankTransactions"],
        "journalEntries": snap["journalEntries"],
        "profitLoss": calculate_profit_and_loss(snap),
    }


@api_v1.get("/gst/{business_id}", tags=["GST & Tax"])
def get_gst_summary(business_id: str, amount: float = 1000, rate: float = 18, mode: str = "exclusive", db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return {
        "calculator": calculate_gst(amount, rate, mode=mode),
        "gstRegistered": snap["profile"]["gstRegistered"],
        "gstin": snap["profile"].get("gstin"),
    }


@api_v1.get("/quotations/{business_id}", tags=["Quotations"])
def get_quotations(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["quotations"]


@api_v1.get("/reports/{business_id}", tags=["Reports"])
def get_reports(business_id: str, db: Session = Depends(get_db)):
    snap = _require_snap(db, business_id)
    return {
        "dashboard": compute_dashboard_metrics(snap),
        "profitLoss": calculate_profit_and_loss(snap),
    }


@api_v1.get("/staff/{business_id}", tags=["Staff"])
def get_staff(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["staff"]


@api_v1.get("/reminders/{business_id}", tags=["Reminders"])
def get_reminders(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["reminders"]


@api_v1.get("/settings/{business_id}", tags=["Settings"])
def get_settings(business_id: str, db: Session = Depends(get_db)):
    return _require_snap(db, business_id)["profile"]


@api_v1.get("/backup/export", tags=["Backup"])
def export_backup(db: Session = Depends(get_db)):
    ensure_demo_seeded(db)
    all_snaps = SQLBusinessRepository(db).list_snapshots()
    return {"version": "kuralmozhi-v2-sql-backup", "businesses": all_snaps}


@api_v1.post("/backup/restore", tags=["Backup"])
def restore_backup(payload: Dict[str, Any], db: Session = Depends(get_db)):
    businesses = payload.get("businesses")
    if not isinstance(businesses, list) or not businesses:
        raise HTTPException(status_code=400, detail="Invalid backup payload.")
    repo = SQLBusinessRepository(db)
    for snap in businesses:
        repo.save_snapshot(snap, commit=False)
    db.commit()
    return {"status": "restored", "count": len(businesses)}


# --- Central AI Agent & Tool Registry ---
@api_v1.get("/assistant/tools", tags=["AI Assistant"])
def get_tool_registry():
    tools = list_tools_as_dicts()
    return {"count": len(tools), "tools": tools}


@api_v1.post("/assistant/chat", tags=["AI Assistant"])
def assistant_chat(req: AssistantChatRequest, request: Request, db: Session = Depends(get_db)):
    _guard(request)
    t0 = time.perf_counter()
    ensure_demo_seeded(db)
    res = CentralAIAgent(db).chat(
        business_id=req.business_id,
        session_id=req.session_id,
        raw_text=req.text,
        actor_role=req.actor_role,
    )
    res["latency_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return res


@api_v1.post("/assistant/confirm", tags=["AI Assistant"])
def assistant_confirm(req: AssistantConfirmRequest, db: Session = Depends(get_db)):
    ensure_demo_seeded(db)
    return CentralAIAgent(db).confirm(
        business_id=req.business_id,
        session_id=req.session_id,
        token=req.token,
        actor_role=req.actor_role,
    )


@api_v1.post("/assistant/cancel", tags=["AI Assistant"])
def assistant_cancel(req: AssistantCancelRequest, db: Session = Depends(get_db)):
    ensure_demo_seeded(db)
    return CentralAIAgent(db).cancel(
        business_id=req.business_id,
        session_id=req.session_id,
        token=req.token,
    )


# --- Voice STT (Faster-Whisper) & Female Neural TTS ---
@api_v1.post("/voice/transcribe", tags=["Voice"])
async def voice_transcribe(file: UploadFile = File(...), language: str = "ta"):
    audio_bytes = await file.read()
    return whisper_adapter.transcribe_bytes(audio_bytes, language=language)


@api_v1.get("/voice/available", tags=["Voice"])
def v1_voice_available():
    from dataclasses import asdict

    provider = tts_router.active_provider()
    return {
        "provider": provider.provider_name,
        "default_voice_id": "ta-IN-PallaviNeural",
        "voices": [asdict(v) for v in SUPPORTED_FEMALE_VOICES],
    }


@api_v1.post("/voice/synthesize", tags=["Voice"])
async def v1_voice_synthesize(req: SynthesizeRequest):
    voice_id = (
        req.voice_id
        if req.voice_id in ALLOWED_VOICES
        else ("en-IN-NeerjaNeural" if req.language == "en" else "ta-IN-PallaviNeural")
    )
    try:
        audio_bytes, provider_name, cache_hit = await tts_router.synthesize(
            text=req.text.strip(),
            voice_id=voice_id,
            speed=req.speed,
            volume=req.volume,
            cacheable=req.cacheable,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Neural TTS failed: {exc}") from exc

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "X-KuralMozhi-Voice": voice_id,
            "X-KuralMozhi-Provider": provider_name,
            "X-KuralMozhi-Cache": "HIT" if cache_hit else "MISS",
        },
    )
