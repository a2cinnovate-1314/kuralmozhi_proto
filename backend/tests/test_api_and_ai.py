from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database.seed import ensure_demo_seeded  # noqa: E402
from app.database.session import Base, get_db  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_kuralmozhi.db"
    test_engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=test_engine)

    with TestingSession() as db:
        ensure_demo_seeded(db)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def test_health_and_tool_registry(client: TestClient):
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    data = h.json()
    assert data["status"] == "ok"
    assert data["businesses_count"] == 4

    tools_res = client.get("/api/v1/assistant/tools")
    assert tools_res.status_code == 200
    assert tools_res.json()["count"] >= 70


def test_1_business_conversation_and_followup(client: TestClient):
    r1 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t1", "text": "Inniku sales evlo?"}).json()
    assert "8,500" in r1["replyText"]
    assert "28" in r1["replyText"]

    r2 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t1", "text": "Nethu vida adhigama?"}).json()
    assert "7,200" in r2["replyText"]
    assert "1,300" in r2["replyText"]

    r3 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t1", "text": "Percentage evlo?"}).json()
    assert "18.06" in r3["replyText"]


def test_2_complete_multimodule_voice_billing(client: TestClient):
    r1 = client.post(
        "/api/v1/assistant/chat",
        json={
            "business_id": "demo_retail",
            "session_id": "t2",
            "text": "Ravi-ku 2 kilo rice, 1 kilo sugar bill pottu cash payment record pannu. Remaining stock-um sollu.",
        },
    ).json()
    assert r1["status"] == "confirm"
    token = r1["confirmationToken"]

    r2 = client.post("/api/v1/assistant/confirm", json={"business_id": "demo_retail", "session_id": "t2", "token": token}).json()
    assert r2["status"] == "ok"
    assert "48" in r2["replyText"]  # Remaining Rice stock: 50 - 2 = 48

    dash = client.get("/api/v1/dashboard/demo_retail").json()
    assert dash["todaySales"] == 8665
    assert dash["todayBillCount"] == 29

    # Stale/reused token must fail!
    r_stale = client.post("/api/v1/assistant/confirm", json={"business_id": "demo_retail", "session_id": "t2", "token": token}).json()
    assert r_stale["status"] == "error"


def test_3_customer_payment_and_4_expense_and_5_inventory(client: TestClient):
    # Customer payment
    p1 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t3", "text": "Ravi kitta 500 rupees payment received"}).json()
    assert p1["status"] == "confirm"
    p2 = client.post("/api/v1/assistant/confirm", json={"business_id": "demo_retail", "session_id": "t3", "token": p1["confirmationToken"]}).json()
    assert p2["status"] == "ok"
    assert "750" in p2["replyText"]

    # Expense recording
    e1 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t4", "text": "Transport expense 300 rupees add pannu"}).json()
    assert e1["status"] == "confirm"
    e2 = client.post("/api/v1/assistant/confirm", json={"business_id": "demo_retail", "session_id": "t4", "token": e1["confirmationToken"]}).json()
    assert e2["status"] == "ok"
    dash = client.get("/api/v1/dashboard/demo_retail").json()
    assert dash["todayExpenses"] == 1150

    # Inventory stock increase
    s1 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t5", "text": "Rice stock 10 kilo increase pannu"}).json()
    assert s1["status"] == "confirm"
    s2 = client.post("/api/v1/assistant/confirm", json={"business_id": "demo_retail", "session_id": "t5", "token": s1["confirmationToken"]}).json()
    assert s2["status"] == "ok"
    assert "60" in s2["replyText"]


def test_6_gst_and_7_service_and_9_cancel_and_13_security(client: TestClient):
    # GST reverse
    gst = client.get("/api/v1/gst/demo_retail?amount=118&rate=18&mode=reverse").json()["calculator"]
    assert gst["baseAmount"] == 100
    assert gst["gstAmount"] == 18

    # Service business isolation + invoice without inventory
    srv_custs = client.get("/api/v1/customers/demo_service").json()
    assert all(c["name"] != "Ravi Kumar" for c in srv_custs)

    inv_res = client.post(
        "/api/v1/invoices/demo_service",
        json={"items": [{"itemId": "srv_install", "quantity": 1}], "paymentMethod": "upi"},
    )
    assert inv_res.status_code == 200

    # Cancel pending expense leaves DB unchanged
    before_count = len(client.get("/api/v1/expenses/demo_retail").json())
    c1 = client.post("/api/v1/assistant/chat", json={"business_id": "demo_retail", "session_id": "t9", "text": "Rent expense 5000 rupees add pannu"}).json()
    assert c1["status"] == "confirm"
    client.post("/api/v1/assistant/cancel", json={"business_id": "demo_retail", "session_id": "t9", "token": c1["confirmationToken"]})
    after_count = len(client.get("/api/v1/expenses/demo_retail").json())
    assert after_count == before_count

    # RBAC security: Cashier cannot record expenses
    denied = client.post(
        "/api/v1/assistant/chat",
        json={"business_id": "demo_retail", "session_id": "t13", "text": "Rent expense 5000 rupees add pannu", "actor_role": "Cashier"},
    ).json()
    assert denied["status"] == "error"
    assert "Permission denied" in denied["replyText"]

    # Auth session token issue & verify
    auth = client.post("/api/v1/auth/session", json={"business_id": "demo_retail", "actor_name": "Rajesh Kumar", "role": "Owner"}).json()
    ver = client.get("/api/v1/auth/verify", headers={"Authorization": f"Bearer {auth['token']}"})
    assert ver.status_code == 200
    assert ver.json()["valid"] is True


def test_7_global_ui_actions_and_petrol_fuel_mapping(client: TestClient):
    cases = [
        ("KuralMozhi, bill create pannu", "NAVIGATE_TO_MODULE", "sales_billing"),
        ("Quotation create pannu", "NAVIGATE_TO_MODULE", "quotations"),
        ("Product add pannu", "OPEN_FORM", "new_product"),
        ("Service add pannu", "OPEN_FORM", "new_service"),
        ("Purchase entry pannu", "OPEN_FORM", "new_purchase"),
        ("Supplier add pannu", "OPEN_FORM", "new_supplier"),
        ("Customer add pannu", "OPEN_FORM", "new_customer"),
        ("Income entry pannu", "OPEN_FORM", "new_income"),
        ("Payment record pannu", "OPEN_FORM", "record_payment"),
        ("Reminder set pannu", "OPEN_FORM", "new_reminder"),
        ("Backup prepare pannu", "DOWNLOAD_DOCUMENT", "backup_json"),
        ("Sales report kaattu", "GENERATE_REPORT", "sales"),
        ("Profit report kaattu", "GENERATE_REPORT", "pnl"),
        ("Continue billing", "NAVIGATE_TO_MODULE", "sales_billing"),
        ("Previous page-ku po", "NAVIGATE_PREVIOUS", None),
    ]
    for cmd, expected_type, expected_val in cases:
        res = client.post(
            "/api/v1/assistant/chat",
            json={"business_id": "demo_retail", "session_id": "ui_test", "text": cmd},
        ).json()
        assert "ui_actions" in res and len(res["ui_actions"]) >= 1, f"Missing ui_actions for {cmd}"
        types = [a["type"] for a in res["ui_actions"]]
        assert expected_type in types, f"{cmd} -> {res['ui_actions']}"
        if expected_val is not None:
            serialized = str(res["ui_actions"])
            assert expected_val in serialized, f"{cmd} -> {res['ui_actions']}"

    # Petrol expense must map to Fuel category and return expense_form UI action
    pet = client.post(
        "/api/v1/assistant/chat",
        json={"business_id": "demo_retail", "session_id": "petrol_test", "text": "Petrol expense 500 add pannu"},
    ).json()
    assert pet["status"] == "confirm"
    assert "Fuel" in pet["confirmationSummary"]
    assert any(a.get("field") == "category" and a.get("value") == "Fuel" for a in pet["ui_actions"])


def test_8_render_deployment_config_helpers(client: TestClient):
    from app.core.config import _normalize_database_url
    from main import _normalize_cors_origins

    assert _normalize_database_url("postgres://user:pass@host:5432/db") == "postgresql+psycopg2://user:pass@host:5432/db"
    assert _normalize_database_url("postgresql://user:pass@host:5432/db") == "postgresql+psycopg2://user:pass@host:5432/db"
    assert _normalize_database_url("postgresql+psycopg2://user:pass@host:5432/db") == "postgresql+psycopg2://user:pass@host:5432/db"
    assert _normalize_database_url("sqlite:///./demo.db") == "sqlite:///./demo.db"
    assert _normalize_database_url("   ").startswith("sqlite:///")
    assert _normalize_cors_origins("kuralmozhi-web.onrender.com,http://localhost:5173/") == [
        "https://kuralmozhi-web.onrender.com",
        "http://localhost:5173",
    ]
    vh = client.get("/api/voice/health")
    assert vh.status_code == 200
    assert vh.json()["default_tamil_voice"] == "ta-IN-PallaviNeural"
