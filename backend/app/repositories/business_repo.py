from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.business_models import (
    AuditLogRecord,
    BusinessRecord,
    CashBankAccountRecord,
    CashBankTransactionRecord,
    CatalogItemRecord,
    CustomerRecord,
    ExpenseEntryRecord,
    IncomeEntryRecord,
    JournalEntryRecord,
    PaymentEntryRecord,
    PurchaseEntryRecord,
    QuotationRecord,
    ReminderRecord,
    SalesInvoiceRecord,
    StaffMemberRecord,
    StockMovementRecord,
    SupplierRecord,
)


def _jload(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


def _jdump(val: Any) -> str:
    return json.dumps(val, ensure_ascii=False)


class SQLBusinessRepository:
    """Authoritative SQLAlchemy repository supporting SQLite (demo) and PostgreSQL (production)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def list_business_ids(self) -> List[str]:
        rows = self.db.execute(select(BusinessRecord.id)).scalars().all()
        return list(rows)

    def get_snapshot(self, business_id: str) -> Optional[Dict[str, Any]]:
        biz = self.db.get(BusinessRecord, business_id)
        if not biz:
            return None

        catalog = self.db.execute(
            select(CatalogItemRecord).where(CatalogItemRecord.business_id == business_id)
        ).scalars().all()
        customers = self.db.execute(
            select(CustomerRecord).where(CustomerRecord.business_id == business_id)
        ).scalars().all()
        suppliers = self.db.execute(
            select(SupplierRecord).where(SupplierRecord.business_id == business_id)
        ).scalars().all()
        sales = self.db.execute(
            select(SalesInvoiceRecord)
            .where(SalesInvoiceRecord.business_id == business_id)
            .order_by(SalesInvoiceRecord.date.desc(), SalesInvoiceRecord.created_at.desc())
        ).scalars().all()
        quotations = self.db.execute(
            select(QuotationRecord)
            .where(QuotationRecord.business_id == business_id)
            .order_by(QuotationRecord.date.desc())
        ).scalars().all()
        purchases = self.db.execute(
            select(PurchaseEntryRecord)
            .where(PurchaseEntryRecord.business_id == business_id)
            .order_by(PurchaseEntryRecord.date.desc())
        ).scalars().all()
        movements = self.db.execute(
            select(StockMovementRecord)
            .where(StockMovementRecord.business_id == business_id)
            .order_by(StockMovementRecord.date.desc(), StockMovementRecord.created_at.desc())
        ).scalars().all()
        payments = self.db.execute(
            select(PaymentEntryRecord)
            .where(PaymentEntryRecord.business_id == business_id)
            .order_by(PaymentEntryRecord.date.desc(), PaymentEntryRecord.created_at.desc())
        ).scalars().all()
        incomes = self.db.execute(
            select(IncomeEntryRecord)
            .where(IncomeEntryRecord.business_id == business_id)
            .order_by(IncomeEntryRecord.date.desc())
        ).scalars().all()
        expenses = self.db.execute(
            select(ExpenseEntryRecord)
            .where(ExpenseEntryRecord.business_id == business_id)
            .order_by(ExpenseEntryRecord.date.desc(), ExpenseEntryRecord.created_at.desc())
        ).scalars().all()
        journals = self.db.execute(
            select(JournalEntryRecord)
            .where(JournalEntryRecord.business_id == business_id)
            .order_by(JournalEntryRecord.date.desc(), JournalEntryRecord.created_at.desc())
        ).scalars().all()
        accounts = self.db.execute(
            select(CashBankAccountRecord).where(CashBankAccountRecord.business_id == business_id)
        ).scalars().all()
        cb_txs = self.db.execute(
            select(CashBankTransactionRecord)
            .where(CashBankTransactionRecord.business_id == business_id)
            .order_by(CashBankTransactionRecord.date.desc(), CashBankTransactionRecord.created_at.desc())
        ).scalars().all()
        staff = self.db.execute(
            select(StaffMemberRecord).where(StaffMemberRecord.business_id == business_id)
        ).scalars().all()
        reminders = self.db.execute(
            select(ReminderRecord).where(ReminderRecord.business_id == business_id)
        ).scalars().all()
        audits = self.db.execute(
            select(AuditLogRecord)
            .where(AuditLogRecord.business_id == business_id)
            .order_by(AuditLogRecord.timestamp.desc())
        ).scalars().all()

        return {
            "profile": {
                "id": biz.id,
                "name": biz.name,
                "ownerName": biz.owner_name,
                "honorific": biz.honorific,
                "businessType": biz.business_type,
                "address": biz.address,
                "state": biz.state,
                "phone": biz.phone,
                "email": biz.email,
                "preferredLanguage": biz.preferred_language,
                "currencySymbol": biz.currency_symbol,
                "currencyCode": biz.currency_code,
                "financialYear": biz.financial_year,
                "gstRegistered": biz.gst_registered,
                "gstin": biz.gstin or None,
                "invoicePrefix": biz.invoice_prefix,
                "quotationPrefix": biz.quotation_prefix,
                "enabledModules": _jload(biz.enabled_modules_json, {}),
                "units": _jload(biz.units_json, []),
                "voiceSettings": _jload(biz.voice_settings_json, {}),
                "securitySettings": _jload(biz.security_settings_json, {}),
                "isDemo": biz.is_demo,
                "onboardingCompleted": biz.onboarding_completed,
            },
            "catalog": [
                {
                    "id": c.id,
                    "businessId": c.business_id,
                    "kind": c.kind,
                    "name": c.name,
                    "aliases": _jload(c.aliases_json, []),
                    "category": c.category,
                    "sku": c.sku or None,
                    "barcode": c.barcode or None,
                    "hsnOrSac": c.hsn_or_sac,
                    "unit": c.unit,
                    "purchaseCost": c.purchase_cost,
                    "sellingPrice": c.selling_price,
                    "gstRate": c.gst_rate,
                    "taxInclusive": c.tax_inclusive,
                    "trackInventory": c.track_inventory,
                    "stock": c.stock,
                    "minStock": c.min_stock,
                    "batchNumber": c.batch_number or None,
                    "expiryDate": c.expiry_date or None,
                    "active": c.active,
                    "createdAt": c.created_at,
                    "updatedAt": c.updated_at,
                }
                for c in catalog
            ],
            "customers": [
                {
                    "id": c.id,
                    "businessId": c.business_id,
                    "name": c.name,
                    "phone": c.phone,
                    "email": c.email or None,
                    "address": c.address or None,
                    "state": c.state or None,
                    "gstin": c.gstin or None,
                    "openingBalance": c.opening_balance,
                    "outstanding": c.outstanding,
                    "creditLimit": c.credit_limit or None,
                    "notes": c.notes or None,
                    "createdAt": c.created_at,
                }
                for c in customers
            ],
            "suppliers": [
                {
                    "id": s.id,
                    "businessId": s.business_id,
                    "name": s.name,
                    "phone": s.phone,
                    "email": s.email or None,
                    "address": s.address or None,
                    "state": s.state or None,
                    "gstin": s.gstin or None,
                    "openingBalance": s.opening_balance,
                    "outstanding": s.outstanding,
                    "notes": s.notes or None,
                    "createdAt": s.created_at,
                }
                for s in suppliers
            ],
            "sales": [
                {
                    "id": s.id,
                    "businessId": s.business_id,
                    "invoiceNumber": s.invoice_number,
                    "date": s.date,
                    "createdAt": s.created_at,
                    "customerId": s.customer_id or None,
                    "customerName": s.customer_name,
                    "placeOfSupply": s.place_of_supply,
                    "isInterstate": s.is_interstate,
                    "isGstInvoice": s.is_gst_invoice,
                    "items": _jload(s.items_json, []),
                    "subtotal": s.subtotal,
                    "discountTotal": s.discount_total,
                    "taxTotal": s.tax_total,
                    "cgstTotal": s.cgst_total,
                    "sgstTotal": s.sgst_total,
                    "igstTotal": s.igst_total,
                    "grandTotal": s.grand_total,
                    "paidAmount": s.paid_amount,
                    "balanceDue": s.balance_due,
                    "paymentMethod": s.payment_method,
                    "status": s.status,
                    "staffId": s.staff_id or None,
                    "staffName": s.staff_name or None,
                    "notes": s.notes or None,
                    "sourceQuotationId": s.source_quotation_id or None,
                }
                for s in sales
            ],
            "quotations": [
                {
                    "id": q.id,
                    "businessId": q.business_id,
                    "quotationNumber": q.quotation_number,
                    "date": q.date,
                    "validUntil": q.valid_until,
                    "customerId": q.customer_id or None,
                    "customerName": q.customer_name,
                    "placeOfSupply": q.place_of_supply,
                    "items": _jload(q.items_json, []),
                    "subtotal": q.subtotal,
                    "discountTotal": q.discount_total,
                    "taxTotal": q.tax_total,
                    "grandTotal": q.grand_total,
                    "status": q.status,
                    "notes": q.notes or None,
                    "convertedInvoiceId": q.converted_invoice_id or None,
                    "createdAt": q.created_at,
                }
                for q in quotations
            ],
            "purchases": [
                {
                    "id": p.id,
                    "businessId": p.business_id,
                    "purchaseNumber": p.purchase_number,
                    "kind": p.kind,
                    "date": p.date,
                    "createdAt": p.created_at,
                    "supplierId": p.supplier_id or None,
                    "supplierName": p.supplier_name,
                    "supplierInvoiceNo": p.supplier_invoice_no or None,
                    "items": _jload(p.items_json, []),
                    "subtotal": p.subtotal,
                    "taxTotal": p.tax_total,
                    "grandTotal": p.grand_total,
                    "paidAmount": p.paid_amount,
                    "balanceDue": p.balance_due,
                    "paymentMethod": p.payment_method,
                    "status": p.status,
                    "notes": p.notes or None,
                }
                for p in purchases
            ],
            "stockMovements": [
                {
                    "id": m.id,
                    "businessId": m.business_id,
                    "itemId": m.item_id,
                    "itemName": m.item_name,
                    "date": m.date,
                    "createdAt": m.created_at,
                    "type": m.type,
                    "quantityDelta": m.quantity_delta,
                    "balanceAfter": m.balance_after,
                    "referenceId": m.reference_id or None,
                    "reason": m.reason,
                }
                for m in movements
            ],
            "payments": [
                {
                    "id": p.id,
                    "businessId": p.business_id,
                    "date": p.date,
                    "createdAt": p.created_at,
                    "direction": p.direction,
                    "partyType": p.party_type,
                    "partyId": p.party_id or None,
                    "partyName": p.party_name,
                    "amount": p.amount,
                    "method": p.method,
                    "referenceNo": p.reference_no,
                    "allocatedInvoiceId": p.allocated_invoice_id or None,
                    "notes": p.notes or None,
                }
                for p in payments
            ],
            "incomes": [
                {
                    "id": i.id,
                    "businessId": i.business_id,
                    "date": i.date,
                    "createdAt": i.created_at,
                    "category": i.category,
                    "title": i.title,
                    "amount": i.amount,
                    "paymentMethod": i.payment_method,
                    "linkedInvoiceId": i.linked_invoice_id or None,
                    "notes": i.notes or None,
                }
                for i in incomes
            ],
            "expenses": [
                {
                    "id": e.id,
                    "businessId": e.business_id,
                    "date": e.date,
                    "createdAt": e.created_at,
                    "category": e.category,
                    "description": e.description,
                    "amount": e.amount,
                    "paymentMethod": e.payment_method,
                    "receiptName": e.receipt_name or None,
                    "notes": e.notes or None,
                }
                for e in expenses
            ],
            "journalEntries": [
                {
                    "id": j.id,
                    "businessId": j.business_id,
                    "date": j.date,
                    "createdAt": j.created_at,
                    "referenceType": j.reference_type,
                    "referenceId": j.reference_id or None,
                    "narration": j.narration,
                    "lines": _jload(j.lines_json, []),
                }
                for j in journals
            ],
            "cashBankAccounts": [
                {
                    "id": a.id,
                    "businessId": a.business_id,
                    "name": a.name,
                    "kind": a.kind,
                    "accountNumberMasked": a.account_number_masked or None,
                    "openingBalance": a.opening_balance,
                    "currentBalance": a.current_balance,
                    "dayOpenedDate": a.day_opened_date or None,
                    "dayOpeningBalance": a.day_opening_balance or None,
                    "dayClosedDate": a.day_closed_date or None,
                }
                for a in accounts
            ],
            "cashBankTransactions": [
                {
                    "id": t.id,
                    "businessId": t.business_id,
                    "accountId": t.account_id,
                    "date": t.date,
                    "createdAt": t.created_at,
                    "type": t.type,
                    "amount": t.amount,
                    "description": t.description,
                    "referenceType": t.reference_type,
                    "referenceId": t.reference_id or None,
                }
                for t in cb_txs
            ],
            "staff": [
                {
                    "id": st.id,
                    "businessId": st.business_id,
                    "name": st.name,
                    "role": st.role,
                    "phone": st.phone,
                    "email": st.email or None,
                    "active": st.active,
                    "permissions": _jload(st.permissions_json, []),
                    "joinedAt": st.joined_at,
                }
                for st in staff
            ],
            "reminders": [
                {
                    "id": r.id,
                    "businessId": r.business_id,
                    "type": r.type,
                    "title": r.title,
                    "description": r.description,
                    "dueDate": r.due_date,
                    "recurring": r.recurring,
                    "status": r.status,
                    "severity": r.severity,
                    "relatedId": r.related_id or None,
                    "createdAt": r.created_at,
                }
                for r in reminders
            ],
            "auditLogs": [
                {
                    "id": al.id,
                    "businessId": al.business_id,
                    "timestamp": al.timestamp,
                    "actor": al.actor,
                    "channel": al.channel,
                    "action": al.action,
                    "module": al.module,
                    "details": al.details,
                }
                for al in audits
            ],
        }

    def list_snapshots(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for bid in self.list_business_ids():
            snap = self.get_snapshot(bid)
            if snap:
                out.append(snap)
        return out

    def save_snapshot(self, snap: Dict[str, Any], commit: bool = True) -> None:
        prof = snap["profile"]
        biz_id = prof["id"]

        # Delete existing child records for clean atomic upsert per business
        for model in (
            CatalogItemRecord,
            CustomerRecord,
            SupplierRecord,
            SalesInvoiceRecord,
            QuotationRecord,
            PurchaseEntryRecord,
            StockMovementRecord,
            PaymentEntryRecord,
            IncomeEntryRecord,
            ExpenseEntryRecord,
            JournalEntryRecord,
            CashBankAccountRecord,
            CashBankTransactionRecord,
            StaffMemberRecord,
            ReminderRecord,
            AuditLogRecord,
        ):
            self.db.execute(delete(model).where(model.business_id == biz_id))

        biz = self.db.get(BusinessRecord, biz_id)
        if not biz:
            biz = BusinessRecord(id=biz_id)
            self.db.add(biz)

        biz.name = prof["name"]
        biz.owner_name = prof["ownerName"]
        biz.honorific = prof.get("honorific", "anna")
        biz.business_type = prof["businessType"]
        biz.address = prof.get("address", "")
        biz.state = prof.get("state", "Tamil Nadu")
        biz.phone = prof.get("phone", "")
        biz.email = prof.get("email", "")
        biz.preferred_language = prof.get("preferredLanguage", "tanglish")
        biz.currency_symbol = prof.get("currencySymbol", "₹")
        biz.currency_code = prof.get("currencyCode", "INR")
        biz.financial_year = prof.get("financialYear", "2026-27")
        biz.gst_registered = bool(prof.get("gstRegistered", True))
        biz.gstin = prof.get("gstin") or ""
        biz.invoice_prefix = prof.get("invoicePrefix", "KM")
        biz.quotation_prefix = prof.get("quotationPrefix", "QT")
        biz.enabled_modules_json = _jdump(prof.get("enabledModules", {}))
        biz.units_json = _jdump(prof.get("units", []))
        biz.voice_settings_json = _jdump(prof.get("voiceSettings", {}))
        biz.security_settings_json = _jdump(prof.get("securitySettings", {}))
        biz.is_demo = bool(prof.get("isDemo", True))
        biz.onboarding_completed = bool(prof.get("onboardingCompleted", True))

        for c in snap.get("catalog", []):
            self.db.add(
                CatalogItemRecord(
                    id=c["id"],
                    business_id=biz_id,
                    kind=c["kind"],
                    name=c["name"],
                    aliases_json=_jdump(c.get("aliases", [])),
                    category=c.get("category", "General"),
                    sku=c.get("sku") or "",
                    barcode=c.get("barcode") or "",
                    hsn_or_sac=c.get("hsnOrSac", "0000"),
                    unit=c.get("unit", "pcs"),
                    purchase_cost=float(c.get("purchaseCost") or 0),
                    selling_price=float(c.get("sellingPrice") or 0),
                    gst_rate=float(c.get("gstRate") or 0),
                    tax_inclusive=bool(c.get("taxInclusive", True)),
                    track_inventory=bool(c.get("trackInventory", True)),
                    stock=float(c.get("stock") or 0),
                    min_stock=float(c.get("minStock") or 0),
                    batch_number=c.get("batchNumber") or "",
                    expiry_date=c.get("expiryDate") or "",
                    active=bool(c.get("active", True)),
                    created_at=c.get("createdAt", ""),
                    updated_at=c.get("updatedAt", ""),
                )
            )

        for c in snap.get("customers", []):
            self.db.add(
                CustomerRecord(
                    id=c["id"],
                    business_id=biz_id,
                    name=c["name"],
                    phone=c.get("phone", ""),
                    email=c.get("email") or "",
                    address=c.get("address") or "",
                    state=c.get("state") or "Tamil Nadu",
                    gstin=c.get("gstin") or "",
                    opening_balance=float(c.get("openingBalance") or 0),
                    outstanding=float(c.get("outstanding") or 0),
                    credit_limit=float(c.get("creditLimit") or 0),
                    notes=c.get("notes") or "",
                    created_at=c.get("createdAt", ""),
                )
            )

        for s in snap.get("suppliers", []):
            self.db.add(
                SupplierRecord(
                    id=s["id"],
                    business_id=biz_id,
                    name=s["name"],
                    phone=s.get("phone", ""),
                    email=s.get("email") or "",
                    address=s.get("address") or "",
                    state=s.get("state") or "Tamil Nadu",
                    gstin=s.get("gstin") or "",
                    opening_balance=float(s.get("openingBalance") or 0),
                    outstanding=float(s.get("outstanding") or 0),
                    notes=s.get("notes") or "",
                    created_at=s.get("createdAt", ""),
                )
            )

        for s in snap.get("sales", []):
            self.db.add(
                SalesInvoiceRecord(
                    id=s["id"],
                    business_id=biz_id,
                    invoice_number=s["invoiceNumber"],
                    date=s["date"],
                    created_at=s.get("createdAt", ""),
                    customer_id=s.get("customerId") or "",
                    customer_name=s.get("customerName", "Walk-in Customer"),
                    place_of_supply=s.get("placeOfSupply", "Tamil Nadu"),
                    is_interstate=bool(s.get("isInterstate", False)),
                    is_gst_invoice=bool(s.get("isGstInvoice", True)),
                    items_json=_jdump(s.get("items", [])),
                    subtotal=float(s.get("subtotal") or 0),
                    discount_total=float(s.get("discountTotal") or 0),
                    tax_total=float(s.get("taxTotal") or 0),
                    cgst_total=float(s.get("cgstTotal") or 0),
                    sgst_total=float(s.get("sgstTotal") or 0),
                    igst_total=float(s.get("igstTotal") or 0),
                    grand_total=float(s.get("grandTotal") or 0),
                    paid_amount=float(s.get("paidAmount") or 0),
                    balance_due=float(s.get("balanceDue") or 0),
                    payment_method=s.get("paymentMethod", "cash"),
                    status=s.get("status", "paid"),
                    staff_id=s.get("staffId") or "",
                    staff_name=s.get("staffName") or "",
                    notes=s.get("notes") or "",
                    source_quotation_id=s.get("sourceQuotationId") or "",
                )
            )

        for q in snap.get("quotations", []):
            self.db.add(
                QuotationRecord(
                    id=q["id"],
                    business_id=biz_id,
                    quotation_number=q["quotationNumber"],
                    date=q["date"],
                    valid_until=q.get("validUntil", ""),
                    customer_id=q.get("customerId") or "",
                    customer_name=q.get("customerName", "Prospective Customer"),
                    place_of_supply=q.get("placeOfSupply", "Tamil Nadu"),
                    items_json=_jdump(q.get("items", [])),
                    subtotal=float(q.get("subtotal") or 0),
                    discount_total=float(q.get("discountTotal") or 0),
                    tax_total=float(q.get("taxTotal") or 0),
                    grand_total=float(q.get("grandTotal") or 0),
                    status=q.get("status", "sent"),
                    notes=q.get("notes") or "",
                    converted_invoice_id=q.get("convertedInvoiceId") or "",
                    created_at=q.get("createdAt", ""),
                )
            )

        for p in snap.get("purchases", []):
            self.db.add(
                PurchaseEntryRecord(
                    id=p["id"],
                    business_id=biz_id,
                    purchase_number=p["purchaseNumber"],
                    kind=p.get("kind", "purchase_invoice"),
                    date=p["date"],
                    created_at=p.get("createdAt", ""),
                    supplier_id=p.get("supplierId") or "",
                    supplier_name=p.get("supplierName", "General Supplier"),
                    supplier_invoice_no=p.get("supplierInvoiceNo") or "",
                    items_json=_jdump(p.get("items", [])),
                    subtotal=float(p.get("subtotal") or 0),
                    tax_total=float(p.get("taxTotal") or 0),
                    grand_total=float(p.get("grandTotal") or 0),
                    paid_amount=float(p.get("paidAmount") or 0),
                    balance_due=float(p.get("balanceDue") or 0),
                    payment_method=p.get("paymentMethod", "bank"),
                    status=p.get("status", "received"),
                    notes=p.get("notes") or "",
                )
            )

        for m in snap.get("stockMovements", []):
            self.db.add(
                StockMovementRecord(
                    id=m["id"],
                    business_id=biz_id,
                    item_id=m["itemId"],
                    item_name=m.get("itemName", ""),
                    date=m["date"],
                    created_at=m.get("createdAt", ""),
                    type=m["type"],
                    quantity_delta=float(m["quantityDelta"]),
                    balance_after=float(m["balanceAfter"]),
                    reference_id=m.get("referenceId") or "",
                    reason=m.get("reason", ""),
                )
            )

        for p in snap.get("payments", []):
            self.db.add(
                PaymentEntryRecord(
                    id=p["id"],
                    business_id=biz_id,
                    date=p["date"],
                    created_at=p.get("createdAt", ""),
                    direction=p["direction"],
                    party_type=p["partyType"],
                    party_id=p.get("partyId") or "",
                    party_name=p["partyName"],
                    amount=float(p["amount"]),
                    method=p["method"],
                    reference_no=p.get("referenceNo", ""),
                    allocated_invoice_id=p.get("allocatedInvoiceId") or "",
                    notes=p.get("notes") or "",
                )
            )

        for i in snap.get("incomes", []):
            self.db.add(
                IncomeEntryRecord(
                    id=i["id"],
                    business_id=biz_id,
                    date=i["date"],
                    created_at=i.get("createdAt", ""),
                    category=i["category"],
                    title=i["title"],
                    amount=float(i["amount"]),
                    payment_method=i["paymentMethod"],
                    linked_invoice_id=i.get("linkedInvoiceId") or "",
                    notes=i.get("notes") or "",
                )
            )

        for e in snap.get("expenses", []):
            self.db.add(
                ExpenseEntryRecord(
                    id=e["id"],
                    business_id=biz_id,
                    date=e["date"],
                    created_at=e.get("createdAt", ""),
                    category=e["category"],
                    description=e["description"],
                    amount=float(e["amount"]),
                    payment_method=e["paymentMethod"],
                    receipt_name=e.get("receiptName") or "",
                    notes=e.get("notes") or "",
                )
            )

        for j in snap.get("journalEntries", []):
            self.db.add(
                JournalEntryRecord(
                    id=j["id"],
                    business_id=biz_id,
                    date=j["date"],
                    created_at=j.get("createdAt", ""),
                    reference_type=j["referenceType"],
                    reference_id=j.get("referenceId") or "",
                    narration=j["narration"],
                    lines_json=_jdump(j.get("lines", [])),
                )
            )

        for a in snap.get("cashBankAccounts", []):
            self.db.add(
                CashBankAccountRecord(
                    id=a["id"],
                    business_id=biz_id,
                    name=a["name"],
                    kind=a["kind"],
                    account_number_masked=a.get("accountNumberMasked") or "",
                    opening_balance=float(a.get("openingBalance") or 0),
                    current_balance=float(a.get("currentBalance") or 0),
                    day_opened_date=a.get("dayOpenedDate") or "",
                    day_opening_balance=float(a.get("dayOpeningBalance") or 0),
                    day_closed_date=a.get("dayClosedDate") or "",
                )
            )

        for t in snap.get("cashBankTransactions", []):
            self.db.add(
                CashBankTransactionRecord(
                    id=t["id"],
                    business_id=biz_id,
                    account_id=t["accountId"],
                    date=t["date"],
                    created_at=t.get("createdAt", ""),
                    type=t["type"],
                    amount=float(t["amount"]),
                    description=t.get("description", ""),
                    reference_type=t.get("referenceType", ""),
                    reference_id=t.get("referenceId") or "",
                )
            )

        for st in snap.get("staff", []):
            self.db.add(
                StaffMemberRecord(
                    id=st["id"],
                    business_id=biz_id,
                    name=st["name"],
                    role=st["role"],
                    phone=st.get("phone", ""),
                    email=st.get("email") or "",
                    active=bool(st.get("active", True)),
                    permissions_json=_jdump(st.get("permissions", [])),
                    joined_at=st.get("joinedAt", ""),
                )
            )

        for r in snap.get("reminders", []):
            self.db.add(
                ReminderRecord(
                    id=r["id"],
                    business_id=biz_id,
                    type=r["type"],
                    title=r["title"],
                    description=r.get("description", ""),
                    due_date=r.get("dueDate", ""),
                    recurring=r.get("recurring", "none"),
                    status=r.get("status", "active"),
                    severity=r.get("severity", "info"),
                    related_id=r.get("relatedId") or "",
                    created_at=r.get("createdAt", ""),
                )
            )

        for al in snap.get("auditLogs", []):
            self.db.add(
                AuditLogRecord(
                    id=al["id"],
                    business_id=biz_id,
                    timestamp=al["timestamp"],
                    actor=al.get("actor", "Owner"),
                    channel=al.get("channel", "ui"),
                    action=al["action"],
                    module=al.get("module", "dashboard"),
                    details=al.get("details", ""),
                )
            )

        if commit:
            self.db.commit()
