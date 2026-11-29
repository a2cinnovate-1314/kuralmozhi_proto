from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from app.database.seed import iso_offset


def r2(n: float) -> float:
    return round(float(n) + 1e-9, 2)


def uid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def compute_dashboard_metrics(snap: Dict[str, Any]) -> Dict[str, Any]:
    today = iso_offset(0)
    yesterday = iso_offset(-1)

    valid_sales = [s for s in snap.get("sales", []) if s.get("status") not in ("cancelled", "returned")]
    today_sales_list = [s for s in valid_sales if s.get("date") == today]
    yesterday_sales_list = [s for s in valid_sales if s.get("date") == yesterday]

    today_sales = r2(sum(float(s["grandTotal"]) for s in today_sales_list))
    yesterday_sales = r2(sum(float(s["grandTotal"]) for s in yesterday_sales_list))
    today_bill_count = len(today_sales_list)

    sales_income = r2(sum(float(s["grandTotal"]) for s in valid_sales))
    other_income = r2(sum(float(i["amount"]) for i in snap.get("incomes", []) if not i.get("linkedInvoiceId")))
    total_income = r2(sales_income + other_income)

    today_expenses = r2(sum(float(e["amount"]) for e in snap.get("expenses", []) if e.get("date") == today))
    total_expenses = r2(sum(float(e["amount"]) for e in snap.get("expenses", [])))

    pending_receivables = r2(sum(max(0.0, float(c.get("outstanding", 0))) for c in snap.get("customers", [])))
    pending_payables = r2(sum(max(0.0, float(s.get("outstanding", 0))) for s in snap.get("suppliers", [])))

    cash_balance = r2(
        sum(float(a.get("currentBalance", 0)) for a in snap.get("cashBankAccounts", []) if a.get("kind") == "cash")
    )
    bank_balance = r2(
        sum(float(a.get("currentBalance", 0)) for a in snap.get("cashBankAccounts", []) if a.get("kind") == "bank")
    )

    low_stock = [
        c for c in snap.get("catalog", [])
        if c.get("active", True) and c.get("trackInventory", False) and 0 < float(c.get("stock", 0)) <= float(c.get("minStock", 0))
    ]
    out_of_stock = [
        c for c in snap.get("catalog", [])
        if c.get("active", True) and c.get("trackInventory", False) and float(c.get("stock", 0)) <= 0
    ]

    return {
        "today": today,
        "yesterday": yesterday,
        "todaySales": today_sales,
        "yesterdaySales": yesterday_sales,
        "todayBillCount": today_bill_count,
        "totalIncome": total_income,
        "todayExpenses": today_expenses,
        "totalExpenses": total_expenses,
        "pendingReceivables": pending_receivables,
        "pendingPayables": pending_payables,
        "cashBalance": cash_balance,
        "bankBalance": bank_balance,
        "lowStockCount": len(low_stock),
        "lowStockItems": low_stock,
        "outOfStockItems": out_of_stock,
    }


def calculate_gst(amount: float, gst_rate: float, mode: str = "exclusive", is_interstate: bool = False, cess_rate: float = 0.0) -> Dict[str, Any]:
    rate = max(0.0, float(gst_rate))
    cess = max(0.0, float(cess_rate))
    total_rate = rate + cess

    if mode == "exclusive":
        base = r2(amount)
        gst_amt = r2(base * rate / 100.0)
        cess_amt = r2(base * cess / 100.0)
        total = r2(base + gst_amt + cess_amt)
    else:
        total = r2(amount)
        base = r2(total / (1.0 + total_rate / 100.0)) if total_rate > 0 else total
        tax_tot = r2(total - base)
        gst_amt = r2(tax_tot * rate / total_rate) if total_rate > 0 else 0.0
        cess_amt = r2(tax_tot - gst_amt)

    cgst = 0.0 if is_interstate else r2(gst_amt / 2.0)
    sgst = 0.0 if is_interstate else r2(gst_amt - cgst)
    igst = gst_amt if is_interstate else 0.0
    return {
        "mode": mode,
        "baseAmount": base,
        "gstRate": rate,
        "gstAmount": gst_amt,
        "cgst": cgst,
        "sgst": sgst,
        "igst": igst,
        "cessAmount": cess_amt,
        "totalAmount": total,
    }


def calculate_profit_and_loss(snap: Dict[str, Any]) -> Dict[str, Any]:
    valid_sales = [s for s in snap.get("sales", []) if s.get("status") not in ("cancelled", "returned")]
    cat_map = {c["id"]: c for c in snap.get("catalog", [])}
    sales_rev = r2(sum(float(s["subtotal"]) for s in valid_sales))
    other_inc = r2(sum(float(i["amount"]) for i in snap.get("incomes", []) if not i.get("linkedInvoiceId")))
    total_rev = r2(sales_rev + other_inc)
    cogs = 0.0
    missing_cost_count = 0

    for s in valid_sales:
        for li in s.get("items", []):
            cat = cat_map.get(li["itemId"])
            cost = li.get("costPrice")
            if cost is None and cat:
                cost = cat.get("purchaseCost")
            if li.get("kind") == "product" and (cost is None or float(cost) <= 0):
                missing_cost_count += 1
            if cost:
                cogs += float(cost) * float(li["quantity"])

    cogs = r2(cogs)
    gross_profit = r2(sales_rev - cogs)
    op_exp = r2(sum(float(e["amount"]) for e in snap.get("expenses", [])))
    net_profit = r2(gross_profit + other_inc - op_exp)
    net_margin = r2((net_profit / total_rev) * 100.0) if total_rev > 0 else 0.0

    return {
        "salesRevenue": sales_rev,
        "otherIncome": other_inc,
        "totalRevenue": total_rev,
        "cogs": cogs,
        "grossProfit": gross_profit,
        "operatingExpenses": op_exp,
        "netProfit": net_profit,
        "netMarginPercent": net_margin,
        "missingCostItemCount": missing_cost_count,
        "hasInsufficientCostData": missing_cost_count > 0,
    }


def _apply_cash_bank(snap: Dict[str, Any], method: str, direction: str, amount: float, desc: str, ref_type: str, ref_id: str) -> None:
    if amount <= 0:
        return
    kind = "cash" if method == "cash" else "bank"
    acc = next((a for a in snap["cashBankAccounts"] if a["kind"] == kind), None)
    if not acc and snap["cashBankAccounts"]:
        acc = snap["cashBankAccounts"][0]
    if not acc:
        return
    delta = amount if direction == "in" else -amount
    acc["currentBalance"] = r2(float(acc["currentBalance"]) + delta)
    snap["cashBankTransactions"].insert(0, {
        "id": uid("cbt"),
        "businessId": snap["profile"]["id"],
        "accountId": acc["id"],
        "date": iso_offset(0),
        "createdAt": now_iso(),
        "type": direction,
        "amount": r2(amount),
        "description": desc,
        "referenceType": ref_type,
        "referenceId": ref_id,
    })


def _add_audit(snap: Dict[str, Any], channel: str, action: str, module: str, details: str) -> None:
    snap["auditLogs"].insert(0, {
        "id": uid("aud"),
        "businessId": snap["profile"]["id"],
        "timestamp": now_iso(),
        "actor": snap["profile"]["ownerName"],
        "channel": channel,
        "action": action,
        "module": module,
        "details": details,
    })


def execute_confirm_sale(snap: Dict[str, Any], payload: Dict[str, Any], channel: str = "ui") -> Dict[str, Any]:
    items_req = payload.get("items", [])
    if not items_req:
        raise ValueError("Cannot confirm an empty bill.")

    cat_map = {c["id"]: c for c in snap["catalog"]}
    inv_enabled = bool(snap["profile"]["enabledModules"].get("inventory", True))
    gst_enabled = bool(snap["profile"].get("gstRegistered", True))

    req_qty: Dict[str, float] = {}
    for row in items_req:
        qty = float(row["quantity"])
        if qty <= 0:
            raise ValueError("Item quantity must be greater than zero.")
        req_qty[row["itemId"]] = req_qty.get(row["itemId"], 0.0) + qty

    for item_id, qty in req_qty.items():
        cat = cat_map.get(item_id)
        if not cat:
            raise ValueError(f"Item {item_id} not found.")
        if inv_enabled and cat.get("trackInventory", False) and float(cat.get("stock", 0)) < qty:
            raise ValueError(f"Insufficient stock for {cat['name']}. Available: {cat['stock']} {cat['unit']}.")

    place = payload.get("placeOfSupply") or snap["profile"]["state"]
    is_interstate = place.strip().lower() != snap["profile"]["state"].strip().lower()
    extra_disc = min(100.0, max(0.0, float(payload.get("discountPercent", 0))))

    line_items = []
    subtotal = 0.0
    cgst_tot = 0.0
    sgst_tot = 0.0
    igst_tot = 0.0
    grand_before_extra = 0.0

    for idx, row in enumerate(items_req):
        cat = cat_map[row["itemId"]]
        qty = float(row["quantity"])
        price = float(row.get("unitPrice", cat["sellingPrice"]))
        disc_pct = min(100.0, max(0.0, float(row.get("discountPercent", 0))))
        gst_rate = float(cat.get("gstRate", 0)) if gst_enabled else 0.0
        gross = r2(qty * price)
        after_disc = r2(gross * (1.0 - disc_pct / 100.0))

        if gst_rate > 0:
            if cat.get("taxInclusive", True):
                taxable = r2(after_disc / (1.0 + gst_rate / 100.0))
                tax_amt = r2(after_disc - taxable)
                line_total = after_disc
            else:
                taxable = after_disc
                tax_amt = r2(taxable * gst_rate / 100.0)
                line_total = r2(taxable + tax_amt)
        else:
            taxable = after_disc
            tax_amt = 0.0
            line_total = after_disc

        cgst = 0.0 if is_interstate else r2(tax_amt / 2.0)
        sgst = 0.0 if is_interstate else r2(tax_amt - cgst)
        igst = tax_amt if is_interstate else 0.0

        subtotal += taxable
        cgst_tot += cgst
        sgst_tot += sgst
        igst_tot += igst
        grand_before_extra += line_total

        line_items.append({
            "id": uid(f"li_{idx}"),
            "itemId": cat["id"],
            "kind": cat["kind"],
            "name": cat["name"],
            "unit": cat["unit"],
            "quantity": qty,
            "unitPrice": price,
            "costPrice": cat.get("purchaseCost", 0),
            "discountPercent": disc_pct,
            "gstRate": gst_rate,
            "taxInclusive": bool(cat.get("taxInclusive", True)),
            "hsnOrSac": cat.get("hsnOrSac", "0000"),
            "taxableAmount": taxable,
            "cgstAmount": cgst,
            "sgstAmount": sgst,
            "igstAmount": igst,
            "totalAmount": line_total,
        })

    factor = 1.0 - extra_disc / 100.0
    adj_sub = r2(subtotal * factor)
    adj_cgst = r2(cgst_tot * factor)
    adj_sgst = r2(sgst_tot * factor)
    adj_igst = r2(igst_tot * factor)
    tax_total = r2(adj_cgst + adj_sgst + adj_igst)
    grand_total = r2(grand_before_extra * factor)
    disc_total = r2(grand_before_extra - grand_total)

    pay_method = payload.get("paymentMethod", "cash")
    if pay_method == "credit":
        paid = 0.0
    elif payload.get("paidAmount") is not None:
        paid = r2(min(grand_total, max(0.0, float(payload["paidAmount"]))))
    else:
        paid = grand_total
    bal_due = r2(grand_total - paid)
    status = "paid" if bal_due <= 0 else ("partial" if paid > 0 else "unpaid")

    customer = next((c for c in snap["customers"] if c["id"] == payload.get("customerId")), None)
    cust_name = customer["name"] if customer else (payload.get("customerName") or "Walk-in Customer")
    if bal_due > 0 and not customer:
        raise ValueError("Please select a registered customer for credit or partial balance.")

    today = iso_offset(0)
    inv_num = f"{snap['profile']['invoicePrefix']}-{len(snap['sales']) + 101:04d}"
    inv_id = uid("inv")
    invoice = {
        "id": inv_id,
        "businessId": snap["profile"]["id"],
        "invoiceNumber": inv_num,
        "date": today,
        "createdAt": now_iso(),
        "customerId": customer["id"] if customer else None,
        "customerName": cust_name,
        "placeOfSupply": place,
        "isInterstate": is_interstate,
        "isGstInvoice": gst_enabled,
        "items": line_items,
        "subtotal": adj_sub,
        "discountTotal": disc_total,
        "taxTotal": tax_total,
        "cgstTotal": adj_cgst,
        "sgstTotal": adj_sgst,
        "igstTotal": adj_igst,
        "grandTotal": grand_total,
        "paidAmount": paid,
        "balanceDue": bal_due,
        "paymentMethod": pay_method,
        "status": status,
        "staffName": snap["profile"]["ownerName"],
        "notes": payload.get("notes"),
    }

    snap["sales"].insert(0, invoice)

    # Stock reduction
    for item_id, qty in req_qty.items():
        cat = cat_map[item_id]
        if inv_enabled and cat.get("trackInventory", False):
            cat["stock"] = r2(float(cat["stock"]) - qty)
            cat["updatedAt"] = today
            snap["stockMovements"].insert(0, {
                "id": uid("sm"),
                "businessId": snap["profile"]["id"],
                "itemId": cat["id"],
                "itemName": cat["name"],
                "date": today,
                "createdAt": now_iso(),
                "type": "sale",
                "quantityDelta": -qty,
                "balanceAfter": cat["stock"],
                "referenceId": inv_id,
                "reason": f"Sales Invoice {inv_num}",
            })

    if customer and bal_due > 0:
        customer["outstanding"] = r2(float(customer["outstanding"]) + bal_due)

    if paid > 0 and pay_method != "credit":
        snap["payments"].insert(0, {
            "id": uid("pay"),
            "businessId": snap["profile"]["id"],
            "date": today,
            "createdAt": now_iso(),
            "direction": "incoming",
            "partyType": "customer" if customer else "other",
            "partyId": customer["id"] if customer else None,
            "partyName": cust_name,
            "amount": paid,
            "method": pay_method,
            "referenceNo": f"{pay_method.upper()}-{uuid.uuid4().hex[:6].upper()}",
            "allocatedInvoiceId": inv_id,
            "notes": f"Payment for {inv_num}",
        })
        _apply_cash_bank(snap, pay_method, "in", paid, f"Sales Receipt {inv_num}", "sale", inv_id)

    je_lines = []
    if paid > 0:
        je_lines.append({
            "accountCode": "1001" if pay_method == "cash" else "1002",
            "accountName": "Cash in Hand" if pay_method == "cash" else "Bank / UPI Account",
            "accountType": "Asset",
            "debit": paid,
            "credit": 0,
        })
    if bal_due > 0:
        je_lines.append({
            "accountCode": "1101",
            "accountName": "Accounts Receivable",
            "accountType": "Asset",
            "debit": bal_due,
            "credit": 0,
            "partyId": customer["id"] if customer else None,
        })
    je_lines.append({
        "accountCode": "4001",
        "accountName": "Sales & Service Revenue",
        "accountType": "Income",
        "debit": 0,
        "credit": adj_sub,
    })
    if tax_total > 0:
        je_lines.append({
            "accountCode": "2101",
            "accountName": "GST Output Payable",
            "accountType": "Liability",
            "debit": 0,
            "credit": tax_total,
        })
    snap["journalEntries"].insert(0, {
        "id": uid("je"),
        "businessId": snap["profile"]["id"],
        "date": today,
        "createdAt": now_iso(),
        "referenceType": "sale",
        "referenceId": inv_id,
        "narration": f"Sales Invoice {inv_num} — {cust_name}",
        "lines": je_lines,
    })

    _add_audit(snap, channel, f"Created Invoice {inv_num}", "sales_billing", f"{cust_name} · ₹{grand_total} · {pay_method.upper()}")
    return invoice


def execute_record_expense(snap: Dict[str, Any], payload: Dict[str, Any], channel: str = "ui") -> Dict[str, Any]:
    amt = r2(float(payload["amount"]))
    if amt <= 0:
        raise ValueError("Expense amount must be greater than zero.")
    cat = payload.get("category", "Other")
    desc = payload.get("description") or f"{cat} expense"
    method = payload.get("paymentMethod", "cash")
    date_str = payload.get("date") or iso_offset(0)
    exp_id = uid("exp")
    exp = {
        "id": exp_id,
        "businessId": snap["profile"]["id"],
        "date": date_str,
        "createdAt": now_iso(),
        "category": cat,
        "description": desc,
        "amount": amt,
        "paymentMethod": method,
        "receiptName": payload.get("receiptName"),
    }
    snap["expenses"].insert(0, exp)
    _apply_cash_bank(snap, method, "out", amt, f"Expense: {cat} ({desc})", "expense", exp_id)
    snap["journalEntries"].insert(0, {
        "id": uid("je"),
        "businessId": snap["profile"]["id"],
        "date": date_str,
        "createdAt": now_iso(),
        "referenceType": "expense",
        "referenceId": exp_id,
        "narration": f"{cat}: {desc}",
        "lines": [
            {"accountCode": "5101", "accountName": f"{cat} Expense", "accountType": "Expense", "debit": amt, "credit": 0},
            {"accountCode": "1001" if method == "cash" else "1002", "accountName": "Cash in Hand" if method == "cash" else "Bank / UPI Account", "accountType": "Asset", "debit": 0, "credit": amt},
        ],
    })
    _add_audit(snap, channel, f"Expense {cat} ₹{amt}", "expenses", desc)
    return exp


def execute_party_payment(snap: Dict[str, Any], payload: Dict[str, Any], channel: str = "ui") -> Dict[str, Any]:
    amt = r2(float(payload["amount"]))
    if amt <= 0:
        raise ValueError("Payment amount must be greater than zero.")
    party_type = payload["partyType"]
    party_id = payload["partyId"]
    method = payload.get("method", "cash")
    today = iso_offset(0)
    pay_id = uid("pay")

    if party_type == "customer":
        cust = next((c for c in snap["customers"] if c["id"] == party_id), None)
        if not cust:
            raise ValueError("Customer not found.")
        cust["outstanding"] = r2(max(0.0, float(cust["outstanding"]) - amt))
        remaining = amt
        for inv in snap["sales"]:
            if inv.get("customerId") == cust["id"] and float(inv.get("balanceDue", 0)) > 0 and remaining > 0:
                apply = r2(min(float(inv["balanceDue"]), remaining))
                remaining = r2(remaining - apply)
                inv["paidAmount"] = r2(float(inv["paidAmount"]) + apply)
                inv["balanceDue"] = r2(float(inv["balanceDue"]) - apply)
                inv["status"] = "paid" if inv["balanceDue"] <= 0 else "partial"
        pay = {
            "id": pay_id, "businessId": snap["profile"]["id"], "date": today, "createdAt": now_iso(),
            "direction": "incoming", "partyType": "customer", "partyId": cust["id"],
            "partyName": cust["name"], "amount": amt, "method": method,
            "referenceNo": f"{method.upper()}-{uuid.uuid4().hex[:6].upper()}",
        }
        snap["payments"].insert(0, pay)
        _apply_cash_bank(snap, method, "in", amt, f"Customer Payment from {cust['name']}", "payment", pay_id)
        snap["journalEntries"].insert(0, {
            "id": uid("je"), "businessId": snap["profile"]["id"], "date": today, "createdAt": now_iso(),
            "referenceType": "payment", "referenceId": pay_id, "narration": f"Receipt from {cust['name']}",
            "lines": [
                {"accountCode": "1001" if method == "cash" else "1002", "accountName": "Cash in Hand" if method == "cash" else "Bank / UPI Account", "accountType": "Asset", "debit": amt, "credit": 0},
                {"accountCode": "1101", "accountName": "Accounts Receivable", "accountType": "Asset", "debit": 0, "credit": amt, "partyId": cust["id"]},
            ],
        })
        _add_audit(snap, channel, f"Collected ₹{amt} from {cust['name']}", "customers", f"Remaining: ₹{cust['outstanding']}")
        return {"payment": pay, "remainingBalance": cust["outstanding"], "partyName": cust["name"]}

    sup = next((s for s in snap["suppliers"] if s["id"] == party_id), None)
    if not sup:
        raise ValueError("Supplier not found.")
    sup["outstanding"] = r2(max(0.0, float(sup["outstanding"]) - amt))
    pay = {
        "id": pay_id, "businessId": snap["profile"]["id"], "date": today, "createdAt": now_iso(),
        "direction": "outgoing", "partyType": "supplier", "partyId": sup["id"],
        "partyName": sup["name"], "amount": amt, "method": method,
        "referenceNo": f"{method.upper()}-{uuid.uuid4().hex[:6].upper()}",
    }
    snap["payments"].insert(0, pay)
    _apply_cash_bank(snap, method, "out", amt, f"Supplier Payment to {sup['name']}", "payment", pay_id)
    _add_audit(snap, channel, f"Paid ₹{amt} to {sup['name']}", "suppliers", f"Remaining payable: ₹{sup['outstanding']}")
    return {"payment": pay, "remainingBalance": sup["outstanding"], "partyName": sup["name"]}


def execute_adjust_stock(snap: Dict[str, Any], payload: Dict[str, Any], channel: str = "ui") -> Dict[str, Any]:
    item = next((c for c in snap["catalog"] if c["id"] == payload["itemId"]), None)
    if not item:
        raise ValueError("Product not found.")
    adj_type = payload.get("type", "stock_in")
    qty = float(payload["quantity"])
    if adj_type == "stock_in":
        delta = qty
    elif adj_type == "adjustment":
        delta = qty - float(item["stock"])
    else:
        delta = -qty
    new_stock = r2(float(item["stock"]) + delta)
    if new_stock < 0:
        raise ValueError(f"Stock cannot go below zero. Current stock is {item['stock']} {item['unit']}.")
    today = iso_offset(0)
    item["stock"] = new_stock
    item["updatedAt"] = today
    mov = {
        "id": uid("sm"), "businessId": snap["profile"]["id"], "itemId": item["id"],
        "itemName": item["name"], "date": today, "createdAt": now_iso(),
        "type": adj_type, "quantityDelta": r2(delta), "balanceAfter": new_stock,
        "reason": payload.get("reason", adj_type),
    }
    snap["stockMovements"].insert(0, mov)
    _add_audit(snap, channel, f"Stock {adj_type}: {item['name']}", "inventory", f"Balance {new_stock} {item['unit']}")
    return {"item": item, "movement": mov}
