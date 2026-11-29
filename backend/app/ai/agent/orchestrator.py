from __future__ import annotations

import json
import re
import time
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.ai.intents.nlu import (
    detect_expense_category,
    detect_payment_method,
    extract_numbers,
    match_catalog_rapidfuzz,
    match_customer_rapidfuzz,
    match_supplier_rapidfuzz,
    normalize_spoken_text,
    parse_multi_bill_items,
)
from app.ai.providers.llm_provider import get_active_llm_provider
from app.ai.tools.registry import TOOL_MAP
from app.models.business_models import PendingConfirmationRecord
from app.repositories.business_repo import SQLBusinessRepository
from app.security.auth import has_permission
from app.services.business_engine import (
    calculate_gst,
    calculate_profit_and_loss,
    compute_dashboard_metrics,
    execute_adjust_stock,
    execute_confirm_sale,
    execute_party_payment,
    execute_record_expense,
    r2,
)

# In-memory session conversation context keyed by (business_id, session_id)
_SESSION_CONTEXTS: Dict[str, Dict[str, Any]] = {}


def get_session_context(business_id: str, session_id: str) -> Dict[str, Any]:
    key = f"{business_id}::{session_id}"
    if key not in _SESSION_CONTEXTS:
        _SESSION_CONTEXTS[key] = {
            "activeSection": "dashboard",
            "currentDateRange": "today",
            "draftBill": None,
            "slotFilling": None,
            "lastTopic": None,
            "lastSalesComparison": None,
            "selectedCustomerId": None,
            "selectedSupplierId": None,
            "selectedItemId": None,
            "lastAssistantSpeech": None,
        }
    return _SESSION_CONTEXTS[key]


def clear_session_context(business_id: str, session_id: str) -> Dict[str, Any]:
    key = f"{business_id}::{session_id}"
    _SESSION_CONTEXTS.pop(key, None)
    return get_session_context(business_id, session_id)


def _fmt_inr(val: float) -> str:
    n = round(float(val), 2)
    if n == int(n):
        return f"₹{int(n):,}"
    return f"₹{n:,.2f}"


def _t(lang: str, h: str, ta: str, tanglish: str, en: str) -> str:
    raw = {"ta": ta, "tanglish": tanglish, "en": en}.get(lang, tanglish)
    return raw.replace("{h}", h or "anna")


class CentralAIAgent:
    """
    Central AI Orchestrator for KURALMOZHI.
    Processes conversational commands, selects allowlisted tools, checks RBAC & module
    applicability, binds confirmations to specific operation parameters, and executes
    validated atomic database transactions.
    """

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = SQLBusinessRepository(db)

    def _create_pending(
        self,
        business_id: str,
        session_id: str,
        tool_id: str,
        params: Dict[str, Any],
        summary: str,
        ttl_seconds: int = 300,
    ) -> str:
        # Expire previous pending tokens for this session so stale confirmations cannot linger
        existing = (
            self.db.query(PendingConfirmationRecord)
            .filter(
                PendingConfirmationRecord.business_id == business_id,
                PendingConfirmationRecord.session_id == session_id,
                PendingConfirmationRecord.status == "pending",
            )
            .all()
        )
        for rec in existing:
            rec.status = "expired"

        token = f"conf_{uuid.uuid4().hex[:12]}"
        now_ep = int(time.time())
        self.db.add(
            PendingConfirmationRecord(
                token=token,
                business_id=business_id,
                session_id=session_id,
                tool_id=tool_id,
                params_json=json.dumps(params, ensure_ascii=False),
                summary=summary,
                status="pending",
                created_at_epoch=now_ep,
                expires_at_epoch=now_ep + ttl_seconds,
            )
        )
        self.db.commit()
        return token

    def confirm(
        self,
        business_id: str,
        session_id: str,
        token: str,
        actor_role: str = "Owner",
    ) -> Dict[str, Any]:
        rec = self.db.get(PendingConfirmationRecord, token)
        if not rec or rec.business_id != business_id or rec.session_id != session_id:
            return {"status": "error", "replyText": "Confirmation token not found for this business session."}
        if rec.status != "pending":
            return {"status": "error", "replyText": f"Confirmation token is no longer active (status: {rec.status})."}
        if int(time.time()) > rec.expires_at_epoch:
            rec.status = "expired"
            self.db.commit()
            return {"status": "error", "replyText": "Confirmation expired. Please repeat the command."}

        tool = TOOL_MAP.get(rec.tool_id)
        if not tool or not has_permission(actor_role, tool.required_permission):
            return {"status": "error", "replyText": f"Role '{actor_role}' does not have permission for {rec.tool_id}."}

        snap = self.repo.get_snapshot(business_id)
        if not snap:
            return {"status": "error", "replyText": "Business not found."}

        params = json.loads(rec.params_json)
        ctx = get_session_context(business_id, session_id)
        lang = snap["profile"]["preferredLanguage"]
        h = snap["profile"].get("honorific", "anna")

        try:
            if rec.tool_id == "confirm_invoice":
                inv = execute_confirm_sale(snap, params, channel="voice")
                rec.status = "executed"
                self.repo.save_snapshot(snap, commit=True)
                ctx["draftBill"] = None
                ctx["lastTopic"] = "sales"

                stock_msg = ""
                if params.get("reportRemainingStock"):
                    rem_parts = []
                    for row in params.get("items", []):
                        c = next((x for x in snap["catalog"] if x["id"] == row["itemId"]), None)
                        if c and c.get("trackInventory"):
                            rem_parts.append(f"{c['name']}: {c['stock']} {c['unit']}")
                    if rem_parts:
                        stock_msg = f" Remaining stock: {', '.join(rem_parts)}."

                reply = _t(
                    lang,
                    h,
                    ta=f"பதிவு பண்ணிட்டேன்! பில் {inv['invoiceNumber']} மொத்தம் {_fmt_inr(inv['grandTotal'])}.{stock_msg} வேற ஏதாவது உதவி வேணுமா?",
                    tanglish=f"Pathivu pannitten! Bill {inv['invoiceNumber']} total {_fmt_inr(inv['grandTotal'])} ({inv['paymentMethod'].upper()}).{stock_msg} Vera edhavadhu udhavi venuma?",
                    en=f"Confirmed invoice {inv['invoiceNumber']} for {_fmt_inr(inv['grandTotal'])}.{stock_msg} Anything else?",
                )
                ctx["lastAssistantSpeech"] = reply
                return {
                    "status": "ok",
                    "toolId": rec.tool_id,
                    "replyText": reply,
                    "spokenText": reply,
                    "snapshot": snap,
                    "context": ctx,
                    "ui_actions": [
                        {"type": "SUBMIT_FORM", "form": "new_invoice"},
                        {"type": "SHOW_NOTIFICATION", "title": f"Invoice {inv['invoiceNumber']} Confirmed", "tone": "success"},
                    ],
                    "dataCard": {
                        "title": f"Invoice {inv['invoiceNumber']}",
                        "metrics": [
                            {"label": "Customer", "value": inv["customerName"]},
                            {"label": "Total", "value": _fmt_inr(inv["grandTotal"])},
                            {"label": "Payment", "value": inv["paymentMethod"].upper()},
                        ],
                    },
                }

            if rec.tool_id == "confirm_expense":
                exp = execute_record_expense(snap, params, channel="voice")
                rec.status = "executed"
                self.repo.save_snapshot(snap, commit=True)
                ctx["slotFilling"] = None
                ctx["lastTopic"] = "expenses"
                reply = _t(
                    lang,
                    h,
                    ta=f"பதிவு பண்ணிட்டேன்! {_fmt_inr(exp['amount'])} {exp['category']} செலவு சேர்க்கப்பட்டது. வேற ஏதாவது உதவி வேணுமா?",
                    tanglish=f"Pathivu pannitten! {_fmt_inr(exp['amount'])} {exp['category']} expense record panniten {h}. Vera edhavadhu udhavi venuma?",
                    en=f"Recorded {exp['category']} expense of {_fmt_inr(exp['amount'])}.",
                )
                ctx["lastAssistantSpeech"] = reply
                return {"status": "ok", "toolId": rec.tool_id, "replyText": reply, "spokenText": reply, "snapshot": snap, "context": ctx}

            if rec.tool_id == "confirm_customer_payment":
                res = execute_party_payment(snap, {"partyType": "customer", **params}, channel="voice")
                rec.status = "executed"
                self.repo.save_snapshot(snap, commit=True)
                reply = _t(
                    lang,
                    h,
                    ta=f"{res['partyName']} இடமிருந்து {_fmt_inr(params['amount'])} வரவு வைக்கப்பட்டது. மீதி பாக்கி {_fmt_inr(res['remainingBalance'])}.",
                    tanglish=f"{res['partyName']} kitta {_fmt_inr(params['amount'])} payment record panniten {h}. Meedhi balance {_fmt_inr(res['remainingBalance'])}.",
                    en=f"Recorded {_fmt_inr(params['amount'])} payment from {res['partyName']}. Remaining balance: {_fmt_inr(res['remainingBalance'])}.",
                )
                ctx["lastAssistantSpeech"] = reply
                return {"status": "ok", "toolId": rec.tool_id, "replyText": reply, "spokenText": reply, "snapshot": snap, "context": ctx}

            if rec.tool_id == "confirm_supplier_payment":
                res = execute_party_payment(snap, {"partyType": "supplier", **params}, channel="voice")
                rec.status = "executed"
                self.repo.save_snapshot(snap, commit=True)
                reply = _t(
                    lang,
                    h,
                    ta=f"{res['partyName']}-க்கு {_fmt_inr(params['amount'])} செலுத்தப்பட்டது. மீதி பாக்கி {_fmt_inr(res['remainingBalance'])}.",
                    tanglish=f"{res['partyName']}-ku {_fmt_inr(params['amount'])} supplier payment record panniten {h}. Meedhi {_fmt_inr(res['remainingBalance'])}.",
                    en=f"Recorded {_fmt_inr(params['amount'])} payment to {res['partyName']}. Remaining payable: {_fmt_inr(res['remainingBalance'])}.",
                )
                ctx["lastAssistantSpeech"] = reply
                return {"status": "ok", "toolId": rec.tool_id, "replyText": reply, "spokenText": reply, "snapshot": snap, "context": ctx}

            if rec.tool_id == "confirm_stock_adjustment":
                res = execute_adjust_stock(snap, params, channel="voice")
                rec.status = "executed"
                self.repo.save_snapshot(snap, commit=True)
                item = res["item"]
                reply = _t(
                    lang,
                    h,
                    ta=f"{item['name']} ஸ்டாக் {item['stock']} {item['unit']} ஆக புதுப்பிக்கப்பட்டது.",
                    tanglish=f"{item['name']} stock update panniten {h}. Ippo {item['stock']} {item['unit']} irukku.",
                    en=f"Updated {item['name']} stock to {item['stock']} {item['unit']}.",
                )
                ctx["lastAssistantSpeech"] = reply
                return {"status": "ok", "toolId": rec.tool_id, "replyText": reply, "spokenText": reply, "snapshot": snap, "context": ctx}

        except Exception as exc:
            self.db.rollback()
            return {"status": "error", "replyText": str(exc), "spokenText": str(exc)}

        return {"status": "error", "replyText": f"Unsupported confirmation tool: {rec.tool_id}"}

    def cancel(self, business_id: str, session_id: str, token: Optional[str] = None) -> Dict[str, Any]:
        if token:
            rec = self.db.get(PendingConfirmationRecord, token)
            if rec and rec.business_id == business_id and rec.status == "pending":
                rec.status = "cancelled"
                self.db.commit()
        else:
            pending = (
                self.db.query(PendingConfirmationRecord)
                .filter(
                    PendingConfirmationRecord.business_id == business_id,
                    PendingConfirmationRecord.session_id == session_id,
                    PendingConfirmationRecord.status == "pending",
                )
                .all()
            )
            for p in pending:
                p.status = "cancelled"
            self.db.commit()

        ctx = clear_session_context(business_id, session_id)
        return {
            "status": "ok",
            "toolId": "cancel_operation",
            "replyText": "Operation cancelled. No database changes were saved.",
            "spokenText": "சரிங்க, ரத்து பண்ணிட்டேன். எந்த மாற்றமும் செய்யல.",
            "context": ctx,
        }

    def chat(
        self,
        business_id: str,
        session_id: str,
        raw_text: str,
        actor_role: str = "Owner",
    ) -> Dict[str, Any]:
        snap = self.repo.get_snapshot(business_id)
        if not snap:
            return {"status": "error", "replyText": "Active business not found."}

        llm_info = get_active_llm_provider().describe()
        ctx = get_session_context(business_id, session_id)
        lang = snap["profile"]["preferredLanguage"]
        h = snap["profile"].get("honorific", "anna")
        norm = normalize_spoken_text(raw_text)

        if not norm:
            msg = "Please speak or type your command clearly."
            return {"status": "clarify", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # Check active pending confirmation in DB for this session
        active_pending = (
            self.db.query(PendingConfirmationRecord)
            .filter(
                PendingConfirmationRecord.business_id == business_id,
                PendingConfirmationRecord.session_id == session_id,
                PendingConfirmationRecord.status == "pending",
            )
            .order_by(PendingConfirmationRecord.created_at_epoch.desc())
            .first()
        )

        if re.search(r"\b(cancel|stop|abort|vendaam|venam|no|வேண்டாம்|நிறுத்து)\b", norm):
            return self.cancel(business_id, session_id, active_pending.token if active_pending else None)

        if active_pending and re.match(r"^(yes|yeah|ok|okay|confirm|aama|seri|ஆமா|சரி)\b", norm):
            return self.confirm(business_id, session_id, active_pending.token, actor_role=actor_role)

        # Slot filling continuation for expense
        if ctx.get("slotFilling") and ctx["slotFilling"].get("intent") == "add_expense":
            nums = extract_numbers(norm)
            amt = nums[0] if nums else ctx["slotFilling"].get("amount")
            cats = ["Rent", "Salary", "Electricity", "Transport", "Fuel", "Maintenance", "Office", "Packaging", "Marketing"]
            cat = detect_expense_category(norm) or next((c for c in cats if c.lower() in norm), ctx["slotFilling"].get("category"))
            if not cat or not amt:
                msg = "Enna expense category matrum amount evlo?"
                ctx["slotFilling"] = {"intent": "add_expense", "category": cat, "amount": amt}
                return {"status": "clarify", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}
            method = detect_payment_method(norm) or "cash"
            token = self._create_pending(
                business_id,
                session_id,
                "confirm_expense",
                {"category": cat, "description": f"{cat} expense (Voice)", "amount": amt, "paymentMethod": method},
                f"{cat} expense {_fmt_inr(amt)} ({method.upper()})",
            )
            ctx["slotFilling"] = None
            ask = _t(
                lang,
                h,
                ta=f"சரிங்க, {_fmt_inr(amt)} {cat} செலவு பதிவு பண்ணலாமா?",
                tanglish=f"Seringa, {_fmt_inr(amt)} {cat} expense add pannalama {h}?",
                en=f"Should I record a {cat} expense of {_fmt_inr(amt)}?",
            )
            return {
                "status": "confirm",
                "toolId": "prepare_expense",
                "confirmationToken": token,
                "confirmationSummary": f"{cat} expense {_fmt_inr(amt)}",
                "replyText": ask,
                "spokenText": ask,
                "context": ctx,
                "llm": llm_info,
            }

        # Greetings
        if re.search(r"\b(hey kuralmozhi|hi kuralmozhi|vanakkam|good morning|hello|hi)\b", norm) and len(norm.split()) <= 4:
            msg = _t(
                lang,
                h,
                ta="வணக்கம்! சொல்லுங்க, இன்னைக்கு என்ன உதவி வேணும்?",
                tanglish=f"Vanakkam! Sollunga {h}, inniku enna help venum?",
                en="Hello! Tell me, how can I help your business today?",
            )
            ctx["lastAssistantSpeech"] = msg
            return {"status": "ok", "toolId": "get_business_summary", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        dash = compute_dashboard_metrics(snap)

        # Follow-up: Sales comparison & Percentage
        if re.search(r"\b(nethu vida adhigama|more than yesterday|compare yesterday|adhigama)\b", norm):
            diff = r2(dash["todaySales"] - dash["yesterdaySales"])
            pct = r2((diff / dash["yesterdaySales"]) * 100) if dash["yesterdaySales"] > 0 else 0.0
            ctx["lastTopic"] = "sales"
            ctx["lastSalesComparison"] = {"today": dash["todaySales"], "yesterday": dash["yesterdaySales"], "diff": diff, "pct": pct}
            msg = _t(
                lang,
                h,
                ta=f"ஆமாங்க! நேத்த விட {_fmt_inr(diff)} அதிகமா இருக்கு (நேற்று {_fmt_inr(dash['yesterdaySales'])})."
                if diff >= 0
                else f"இல்லைங்க, நேத்த விட {_fmt_inr(abs(diff))} கம்மியா இருக்கு.",
                tanglish=f"Aamanga! Nethu vida {_fmt_inr(diff)} adhigama irukku {h}. Nethu sales {_fmt_inr(dash['yesterdaySales'])}.",
                en=f"Today's sales are {_fmt_inr(diff)} {'higher' if diff >= 0 else 'lower'} than yesterday ({_fmt_inr(dash['yesterdaySales'])}).",
            )
            ctx["lastAssistantSpeech"] = msg
            return {
                "status": "ok",
                "toolId": "compare_sales",
                "replyText": msg,
                "spokenText": msg,
                "context": ctx,
                "dataCard": {"title": "Sales Comparison", "metrics": [{"label": "Today", "value": _fmt_inr(dash["todaySales"])}, {"label": "Yesterday", "value": _fmt_inr(dash["yesterdaySales"])}, {"label": "Diff", "value": _fmt_inr(diff)}]},
                "llm": llm_info,
            }

        if re.search(r"\b(percentage evlo|what percentage|percent evlo)\b", norm) and (ctx.get("lastTopic") == "sales" or ctx.get("lastSalesComparison")):
            diff = r2(dash["todaySales"] - dash["yesterdaySales"])
            pct = r2((diff / dash["yesterdaySales"]) * 100) if dash["yesterdaySales"] > 0 else 0.0
            msg = _t(
                lang,
                h,
                ta=f"தோராயமாக {abs(pct)} சதவீதம் அதிகரிச்சிருக்கு.",
                tanglish=f"Approximate-ah {abs(pct)} percent {'increase' if pct >= 0 else 'decrease'} aagirukku {h}.",
                en=f"Approximately {abs(pct)}% {'increase' if pct >= 0 else 'decrease'} compared to yesterday.",
            )
            ctx["lastAssistantSpeech"] = msg
            return {"status": "ok", "toolId": "compare_sales", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # Today / Yesterday Sales
        if re.search(r"\b(inniku|today)\b.*\bsales\b|\bsales evlo\b", norm):
            ctx["lastTopic"] = "sales"
            msg = _t(
                lang,
                h,
                ta=f"இன்னைக்கு உங்களோட மொத்த சேல்ஸ் {_fmt_inr(dash['todaySales'])} ({dash['todayBillCount']} பில்கள்).",
                tanglish=f"Inniku unga total sales {_fmt_inr(dash['todaySales'])} {h} ({dash['todayBillCount']} bills).",
                en=f"Today's total sales are {_fmt_inr(dash['todaySales'])} across {dash['todayBillCount']} bills.",
            )
            ctx["lastAssistantSpeech"] = msg
            return {
                "status": "ok",
                "toolId": "get_sales_summary",
                "replyText": msg,
                "spokenText": msg,
                "context": ctx,
                "dataCard": {"title": "Today's Sales", "metrics": [{"label": "Sales", "value": _fmt_inr(dash["todaySales"])}, {"label": "Bills", "value": str(dash["todayBillCount"])}]},
                "llm": llm_info,
            }

        if re.search(r"\b(nethu|yesterday)\b.*\bsales\b", norm):
            ctx["lastTopic"] = "sales"
            msg = f"Nethu total sales {_fmt_inr(dash['yesterdaySales'])} {h}."
            ctx["lastAssistantSpeech"] = msg
            return {"status": "ok", "toolId": "get_sales_summary", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # Expense Recording
        if ("expense" in norm or detect_expense_category(norm)) and re.search(r"\b(add|record|enter|pannu|sollu)\b", norm) and "bill" not in norm and "invoice" not in norm:
            if not has_permission(actor_role, "expenses"):
                return {"status": "error", "replyText": f"Permission denied for role {actor_role} to record expenses."}
            nums = extract_numbers(norm)
            amt = nums[0] if nums else None
            cats = ["Rent", "Salary", "Electricity", "Transport", "Fuel", "Maintenance", "Office", "Packaging", "Marketing"]
            cat = detect_expense_category(norm) or next((c for c in cats if c.lower() in norm), None)
            if not cat or not amt:
                ctx["slotFilling"] = {"intent": "add_expense", "category": cat, "amount": amt}
                msg = "Enna expense category matrum amount evlo?"
                return {
                    "status": "clarify",
                    "replyText": msg,
                    "spokenText": msg,
                    "context": ctx,
                    "ui_actions": [
                        {"type": "NAVIGATE_TO_MODULE", "module": "expenses", "subTab": "expenses"},
                        {"type": "OPEN_FORM", "form": "new_expense"},
                    ],
                    "llm": llm_info,
                }
            method = detect_payment_method(norm) or "cash"
            token = self._create_pending(
                business_id,
                session_id,
                "confirm_expense",
                {"category": cat, "description": f"{cat} expense (Voice)", "amount": amt, "paymentMethod": method},
                f"{cat} expense {_fmt_inr(amt)} ({method.upper()})",
            )
            ask = _t(
                lang,
                h,
                ta=f"சரிங்க, {_fmt_inr(amt)} {cat} செலவு பதிவு பண்ணலாமா?",
                tanglish=f"Seringa, {_fmt_inr(amt)} {cat} expense add pannalama {h}?",
                en=f"Should I record a {cat} expense of {_fmt_inr(amt)}?",
            )
            return {
                "status": "confirm",
                "toolId": "prepare_expense",
                "confirmationToken": token,
                "confirmationSummary": f"{cat} expense {_fmt_inr(amt)}",
                "replyText": ask,
                "spokenText": ask,
                "context": ctx,
                "ui_actions": [
                    {"type": "NAVIGATE_TO_MODULE", "module": "expenses", "subTab": "expenses"},
                    {"type": "OPEN_FORM", "form": "new_expense"},
                    {"type": "UPDATE_FORM_FIELD", "form": "new_expense", "field": "category", "value": cat},
                    {"type": "UPDATE_FORM_FIELD", "form": "new_expense", "field": "amount", "value": str(amt)},
                ],
                "llm": llm_info,
            }

        # Multi-module / Multi-item Voice Billing (e.g. "Ravi-ku 2 kilo rice, 1 kilo sugar bill pottu cash payment record pannu. Remaining stock-um sollu.")
        if re.search(r"\b(bill|invoice)\b", norm) or (re.search(r"\badd pannu\b", norm) and "expense" not in norm):
            if not has_permission(actor_role, "sales_billing"):
                return {"status": "error", "replyText": f"Role '{actor_role}' cannot create sales invoices."}

            parsed_items = parse_multi_bill_items(norm, snap["catalog"])
            cust = match_customer_rapidfuzz(norm, snap["customers"])
            pay_method = detect_payment_method(norm)
            report_rem = bool(re.search(r"\b(remaining stock|stock-um|meedhi stock)\b", norm))

            if parsed_items:
                # Stock validation
                for p in parsed_items:
                    it = p["item"]
                    if snap["profile"]["enabledModules"].get("inventory") and it.get("trackInventory") and float(it["stock"]) < p["quantity"]:
                        msg = f"Insufficient stock for {it['name']}. Available: {it['stock']} {it['unit']}."
                        return {"status": "error", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

                draft = ctx.get("draftBill") or {"customerId": None, "customerName": "Walk-in Customer", "paymentMethod": "cash", "items": []}
                if cust:
                    draft["customerId"] = cust["id"]
                    draft["customerName"] = cust["name"]
                if pay_method:
                    draft["paymentMethod"] = pay_method

                for p in parsed_items:
                    it = p["item"]
                    existing = next((x for x in draft["items"] if x["itemId"] == it["id"]), None)
                    price = p["customPrice"] if p["customPrice"] is not None else float(it["sellingPrice"])
                    if existing:
                        existing["quantity"] = r2(existing["quantity"] + p["quantity"])
                    else:
                        draft["items"].append({
                            "itemId": it["id"], "name": it["name"], "unit": it["unit"],
                            "quantity": p["quantity"], "unitPrice": price,
                        })

                ctx["draftBill"] = draft
                ctx["lastTopic"] = "billing"
                total_est = r2(sum(x["quantity"] * x["unitPrice"] for x in draft["items"]))

                # If user already asked to confirm or specified full bill + payment in one utterance, request bound confirmation!
                if pay_method or re.search(r"\bconfirm\b", norm):
                    token = self._create_pending(
                        business_id,
                        session_id,
                        "confirm_invoice",
                        {
                            "items": [{"itemId": x["itemId"], "quantity": x["quantity"], "unitPrice": x["unitPrice"]} for x in draft["items"]],
                            "customerId": draft.get("customerId"),
                            "customerName": draft.get("customerName"),
                            "paymentMethod": draft["paymentMethod"],
                            "reportRemainingStock": report_rem,
                        },
                        f"Invoice for {draft['customerName']} · {_fmt_inr(total_est)} ({draft['paymentMethod'].upper()})",
                    )
                    ask = _t(
                        lang,
                        h,
                        ta=f"{draft['customerName']}-க்கு மொத்தம் {_fmt_inr(total_est)} ({draft['paymentMethod'].upper()}) பில் உறுதி செய்யலாமா?",
                        tanglish=f"{draft['customerName']}-ku total {_fmt_inr(total_est)} ({draft['paymentMethod'].upper()}) bill confirm pannalama {h}?",
                        en=f"Confirm invoice for {draft['customerName']} totaling {_fmt_inr(total_est)} via {draft['paymentMethod'].upper()}?",
                    )
                    return {
                        "status": "confirm",
                        "toolId": "confirm_invoice",
                        "confirmationToken": token,
                        "confirmationSummary": f"{draft['customerName']} · {_fmt_inr(total_est)}",
                        "replyText": ask,
                        "spokenText": ask,
                        "context": ctx,
                        "llm": llm_info,
                    }

                msg = f"Draft bill updated for {draft['customerName']}. Subtotal {_fmt_inr(total_est)}."
                return {"status": "ok", "toolId": "add_invoice_item", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

            if re.search(r"\bconfirm\b", norm) and ctx.get("draftBill") and ctx["draftBill"]["items"]:
                draft = ctx["draftBill"]
                total_est = r2(sum(x["quantity"] * x["unitPrice"] for x in draft["items"]))
                token = self._create_pending(
                    business_id,
                    session_id,
                    "confirm_invoice",
                    {
                        "items": [{"itemId": x["itemId"], "quantity": x["quantity"], "unitPrice": x["unitPrice"]} for x in draft["items"]],
                        "customerId": draft.get("customerId"),
                        "customerName": draft.get("customerName"),
                        "paymentMethod": pay_method or draft.get("paymentMethod", "cash"),
                    },
                    f"Confirm Invoice · {_fmt_inr(total_est)}",
                )
                ask = f"Confirm bill for {_fmt_inr(total_est)}?"
                return {"status": "confirm", "toolId": "confirm_invoice", "confirmationToken": token, "confirmationSummary": f"Bill {_fmt_inr(total_est)}", "replyText": ask, "spokenText": ask, "context": ctx, "llm": llm_info}

        # Customer Lookup & Payment
        cust = match_customer_rapidfuzz(norm, snap["customers"])
        if cust:
            if re.search(r"\b(payment received|paid|received|kitta)\b", norm):
                if not has_permission(actor_role, "customers"):
                    return {"status": "error", "replyText": f"Permission denied for role {actor_role}."}
                nums = extract_numbers(norm)
                if not nums:
                    msg = f"How much payment did {cust['name']} pay?"
                    return {"status": "clarify", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}
                amt = nums[0]
                method = detect_payment_method(norm) or "cash"
                token = self._create_pending(
                    business_id,
                    session_id,
                    "confirm_customer_payment",
                    {"partyId": cust["id"], "amount": amt, "method": method},
                    f"Collect {_fmt_inr(amt)} from {cust['name']} ({method.upper()})",
                )
                ask = f"{cust['name']} kitta {_fmt_inr(amt)} payment record pannalama {h}?"
                return {"status": "confirm", "toolId": "prepare_customer_payment", "confirmationToken": token, "confirmationSummary": f"Collect {_fmt_inr(amt)} from {cust['name']}", "replyText": ask, "spokenText": ask, "context": ctx, "llm": llm_info}

            msg = f"{cust['name']} pending balance is {_fmt_inr(cust['outstanding'])}."
            ctx["selectedCustomerId"] = cust["id"]
            return {"status": "ok", "toolId": "get_customer_balance", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # Supplier Lookup
        sup = match_supplier_rapidfuzz(norm, snap["suppliers"])
        if sup:
            msg = f"{sup['name']} pending payable is {_fmt_inr(sup['outstanding'])}."
            ctx["selectedSupplierId"] = sup["id"]
            return {"status": "ok", "toolId": "get_supplier_balance", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # Stock Check & Increase
        if "stock" in norm:
            if not snap["profile"]["enabledModules"].get("inventory", True):
                msg = "Inventory module is disabled for this business profile."
                return {"status": "clarify", "toolId": "get_inventory", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}
            if "low stock" in norm:
                low = dash["lowStockItems"]
                msg = f"Low stock ({len(low)}): {', '.join(f'{i['name']} ({i['stock']} {i['unit']})' for i in low)}." if low else "All items have healthy stock."
                return {"status": "ok", "toolId": "get_low_stock", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}
            matched = match_catalog_rapidfuzz(norm, snap["catalog"])
            if matched:
                item = matched[0]
                if re.search(r"\b(increase|add|restock)\b", norm):
                    if not has_permission(actor_role, "inventory"):
                        return {"status": "error", "replyText": f"Permission denied for role {actor_role} to modify inventory."}
                    nums = extract_numbers(norm)
                    if not nums:
                        return {"status": "clarify", "replyText": f"How many {item['unit']} of {item['name']} should I add?", "context": ctx}
                    qty = nums[0]
                    token = self._create_pending(
                        business_id,
                        session_id,
                        "confirm_stock_adjustment",
                        {"itemId": item["id"], "type": "stock_in", "quantity": qty, "reason": "Voice stock-in"},
                        f"Increase {item['name']} stock by +{qty:g} {item['unit']}",
                    )
                    ask = f"{item['name']} stock {qty:g} {item['unit']} increase pannalama {h}?"
                    return {"status": "confirm", "toolId": "prepare_stock_adjustment", "confirmationToken": token, "confirmationSummary": f"+{qty:g} {item['unit']} {item['name']}", "replyText": ask, "spokenText": ask, "context": ctx, "llm": llm_info}

                msg = f"{item['name']} current stock is {item['stock']} {item['unit']}."
                return {"status": "ok", "toolId": "get_product_stock", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        # GST & Profit Calculations
        if "gst" in norm:
            nums = extract_numbers(norm)
            if nums:
                amt = nums[0]
                rate = nums[1] if len(nums) > 1 else 18.0
                rev = bool(re.search(r"\b(remove|reverse|inclusive)\b", norm))
                res = calculate_gst(amt, rate, mode="reverse" if rev else "exclusive")
                msg = f"Base {_fmt_inr(res['baseAmount'])}, GST {_fmt_inr(res['gstAmount'])}, Total {_fmt_inr(res['totalAmount'])}."
                return {"status": "ok", "toolId": "calculate_reverse_gst" if rev else "calculate_gst", "replyText": msg, "spokenText": msg, "context": ctx, "llm": llm_info}

        if "profit" in norm and "report" not in norm:
            pnl = calculate_profit_and_loss(snap)
            msg = f"Revenue {_fmt_inr(pnl['totalRevenue'])}, COGS {_fmt_inr(pnl['cogs'])}, Net Profit {_fmt_inr(pnl['netProfit'])} ({pnl['netMarginPercent']}% margin)."
            return {"status": "ok", "toolId": "get_profit_loss", "replyText": msg, "spokenText": msg, "context": ctx, "ui_actions": [{"type": "NAVIGATE_TO_MODULE", "module": "profit_loss", "subTab": "pnl"}], "llm": llm_info}

        # Global UI & Module Navigation / Form Launch Commands
        if re.search(r"\b(previous page|go back|back po|munnadikku po)\b", norm):
            msg = "Going back to the previous page."
            return {"status": "ok", "toolId": "navigate_previous", "replyText": msg, "spokenText": msg, "context": ctx, "ui_actions": [{"type": "NAVIGATE_PREVIOUS"}], "llm": llm_info}

        if re.search(r"\b(continue billing|resume billing|billing continue)\b", norm):
            msg = "Resuming your active billing workspace."
            return {"status": "ok", "toolId": "resume_billing", "replyText": msg, "spokenText": msg, "context": ctx, "ui_actions": [{"type": "NAVIGATE_TO_MODULE", "module": "sales_billing", "subTab": "new_bill"}, {"type": "FOCUS_FIELD", "field": "items"}], "llm": llm_info}

        nav_rules = [
            (r"\b(quotation|estimate)\b.*\b(create|open|pottu|pannu|add|kaattu)\b", "Opened Quotation builder.", [{"type": "NAVIGATE_TO_MODULE", "module": "quotations", "subTab": "new_bill"}, {"type": "CREATE_DRAFT", "workflow": "quotation"}, {"type": "OPEN_FORM", "form": "new_quotation"}]),
            (r"\b(bill create|new bill|new invoice|create invoice)\b", "Opened Sales Billing invoice workspace.", [{"type": "NAVIGATE_TO_MODULE", "module": "sales_billing", "subTab": "new_bill"}, {"type": "CREATE_DRAFT", "workflow": "invoice"}, {"type": "OPEN_FORM", "form": "new_invoice"}]),
            (r"\bproduct\b.*\b(add|create|new|pannu)\b", "Opened Add Product form.", [{"type": "NAVIGATE_TO_MODULE", "module": "products_services"}, {"type": "OPEN_FORM", "form": "new_product"}]),
            (r"\bservice\b.*\b(add|create|new|pannu)\b", "Opened Add Service form.", [{"type": "NAVIGATE_TO_MODULE", "module": "products_services"}, {"type": "OPEN_FORM", "form": "new_service"}]),
            (r"\bpurchase\b.*\b(entry|add|create|open|pannu|kaattu)\b", "Opened Purchase Entry form.", [{"type": "NAVIGATE_TO_MODULE", "module": "purchases", "subTab": "purchases"}, {"type": "OPEN_FORM", "form": "new_purchase"}]),
            (r"\bsupplier\b.*\b(add|create|new|pannu|open)\b", "Opened Add Supplier form.", [{"type": "NAVIGATE_TO_MODULE", "module": "suppliers", "subTab": "suppliers"}, {"type": "OPEN_FORM", "form": "new_supplier"}]),
            (r"\bcustomer\b.*\b(add|create|new|pannu|open)\b", "Opened Add Customer form.", [{"type": "NAVIGATE_TO_MODULE", "module": "customers", "subTab": "customers"}, {"type": "OPEN_FORM", "form": "new_customer"}]),
            (r"\bincome\b.*\b(entry|add|record|pannu|open)\b", "Opened Income Entry form.", [{"type": "NAVIGATE_TO_MODULE", "module": "income", "subTab": "income"}, {"type": "OPEN_FORM", "form": "new_income"}]),
            (r"\bpayment\b.*\b(record|add|entry|open|pannu)\b", "Opened Payment Recording workspace.", [{"type": "NAVIGATE_TO_MODULE", "module": "payments", "subTab": "payments"}, {"type": "OPEN_FORM", "form": "record_payment"}]),
            (r"\breminder\b.*\b(set|add|create|open|pannu)\b", "Opened Reminder setup form.", [{"type": "NAVIGATE_TO_MODULE", "module": "reminders", "subTab": "reminders"}, {"type": "OPEN_FORM", "form": "new_reminder"}]),
            (r"\bbackup\b.*\b(prepare|export|download|pannu|open)\b", "Prepared Backup & Restore workspace.", [{"type": "NAVIGATE_TO_MODULE", "module": "backup_restore", "subTab": "security"}, {"type": "DOWNLOAD_DOCUMENT", "docType": "backup_json"}]),
            (r"\bprofit\b.*\breport\b", "Opened Profit & Loss report.", [{"type": "NAVIGATE_TO_MODULE", "module": "profit_loss", "subTab": "pnl"}, {"type": "GENERATE_REPORT", "reportType": "pnl"}]),
            (r"\bsales\b.*\breport\b", "Opened Sales report.", [{"type": "NAVIGATE_TO_MODULE", "module": "reports", "subTab": "reports"}, {"type": "GENERATE_REPORT", "reportType": "sales"}]),
        ]
        for pattern, msg, actions in nav_rules:
            if re.search(pattern, norm):
                return {"status": "ok", "toolId": "ui_navigation", "replyText": msg, "spokenText": msg, "context": ctx, "ui_actions": actions, "llm": llm_info}

        fallback = "Sorry, command puriyala. Try 'Inniku sales evlo?', '2 kilo rice add pannu', or 'Transport expense 300 rupees add pannu'."
        return {"status": "clarify", "replyText": fallback, "spokenText": fallback, "context": ctx, "llm": llm_info}
