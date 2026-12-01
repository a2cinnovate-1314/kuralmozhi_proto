from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Dict, List

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.repositories.business_repo import SQLBusinessRepository


def iso_offset(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def default_modules(btype: str) -> Dict[str, bool]:
    base = {
        "dashboard": True,
        "assistant": True,
        "sales_billing": True,
        "products_services": True,
        "purchases": True,
        "inventory": True,
        "customers": True,
        "suppliers": True,
        "payments": True,
        "income": True,
        "expenses": True,
        "ledger": True,
        "cash_bank": True,
        "gst_tax": True,
        "profit_loss": True,
        "quotations": True,
        "reports": True,
        "calculator": True,
        "staff": True,
        "reminders": True,
        "settings": True,
        "security": True,
    }
    if btype in ("service", "freelancer"):
        base["inventory"] = False
        base["purchases"] = btype == "service"
        base["suppliers"] = btype == "service"
        base["staff"] = btype == "service"
    return base


def _make_line(line_id: str, item: Dict[str, Any], qty: float) -> Dict[str, Any]:
    price = float(item["sellingPrice"])
    total = round(qty * price, 2)
    gst_rate = float(item.get("gstRate", 0))
    if gst_rate > 0 and item.get("taxInclusive", True):
        taxable = round(total / (1 + gst_rate / 100), 2)
    else:
        taxable = total
    tax = round(total - taxable, 2)
    cgst = round(tax / 2, 2)
    sgst = round(tax - cgst, 2)
    return {
        "id": line_id,
        "itemId": item["id"],
        "kind": item["kind"],
        "name": item["name"],
        "unit": item["unit"],
        "quantity": qty,
        "unitPrice": price,
        "costPrice": item.get("purchaseCost", 0),
        "discountPercent": 0,
        "gstRate": gst_rate,
        "taxInclusive": bool(item.get("taxInclusive", True)),
        "hsnOrSac": item.get("hsnOrSac", "0000"),
        "taxableAmount": taxable,
        "cgstAmount": cgst,
        "sgstAmount": sgst,
        "igstAmount": 0,
        "totalAmount": total,
    }


def _build_retail_seed() -> Dict[str, Any]:
    biz_id = "demo_retail"
    today = iso_offset(0)
    yesterday = iso_offset(-1)
    two_days = iso_offset(-2)
    five_days = iso_offset(-5)

    catalog = [
        {
            "id": "ret_rice", "businessId": biz_id, "kind": "product", "name": "Ponni Rice",
            "aliases": ["rice", "arisi", "அரிசி", "ponni rice", "ponni"], "category": "Grains & Staples",
            "sku": "RET-101", "barcode": "890100101", "hsnOrSac": "1006", "unit": "kg",
            "purchaseCost": 48, "sellingPrice": 60, "gstRate": 0, "taxInclusive": True,
            "trackInventory": True, "stock": 50, "minStock": 15, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_sugar", "businessId": biz_id, "kind": "product", "name": "Refined Sugar",
            "aliases": ["sugar", "cheeni", "sarkarai", "சர்க்கரை"], "category": "Grains & Staples",
            "sku": "RET-102", "barcode": "890100102", "hsnOrSac": "1701", "unit": "kg",
            "purchaseCost": 38, "sellingPrice": 45, "gstRate": 5, "taxInclusive": True,
            "trackInventory": True, "stock": 5, "minStock": 10, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_oil", "businessId": biz_id, "kind": "product", "name": "Cooking Oil (Sunflower)",
            "aliases": ["cooking oil", "oil", "sunflower oil", "ennai", "எண்ணெய்"], "category": "Oils & Ghee",
            "sku": "RET-103", "barcode": "890100103", "hsnOrSac": "1512", "unit": "litre",
            "purchaseCost": 118, "sellingPrice": 140, "gstRate": 5, "taxInclusive": True,
            "trackInventory": True, "stock": 20, "minStock": 8, "batchNumber": "OIL-B26",
            "expiryDate": iso_offset(180), "active": True, "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_wheat", "businessId": biz_id, "kind": "product", "name": "Wheat Flour (Atta)",
            "aliases": ["wheat flour", "wheat", "atta", "godhumai", "கோதுமை மாவு"], "category": "Grains & Staples",
            "sku": "RET-104", "barcode": "890100104", "hsnOrSac": "1101", "unit": "kg",
            "purchaseCost": 42, "sellingPrice": 52, "gstRate": 0, "taxInclusive": True,
            "trackInventory": True, "stock": 30, "minStock": 10, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_tea", "businessId": biz_id, "kind": "product", "name": "Nilgiri Tea Powder",
            "aliases": ["tea powder", "tea", "tea thool", "டீ தூள்"], "category": "Beverages",
            "sku": "RET-105", "barcode": "890100105", "hsnOrSac": "0902", "unit": "kg",
            "purchaseCost": 240, "sellingPrice": 310, "gstRate": 5, "taxInclusive": True,
            "trackInventory": True, "stock": 12, "minStock": 5, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_soap", "businessId": biz_id, "kind": "product", "name": "Herbal Bath Soap",
            "aliases": ["soap", "bath soap", "சோப்பு"], "category": "Personal Care",
            "sku": "RET-106", "barcode": "890100106", "hsnOrSac": "3401", "unit": "packet",
            "purchaseCost": 30, "sellingPrice": 40, "gstRate": 18, "taxInclusive": True,
            "trackInventory": True, "stock": 45, "minStock": 12, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_dal", "businessId": biz_id, "kind": "product", "name": "Toor Dal",
            "aliases": ["dal", "toor dal", "thuvaram paruppu", "பருப்பு"], "category": "Pulses",
            "sku": "RET-107", "hsnOrSac": "0713", "unit": "kg",
            "purchaseCost": 120, "sellingPrice": 145, "gstRate": 0, "taxInclusive": True,
            "trackInventory": True, "stock": 18, "minStock": 6, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
        {
            "id": "ret_groundnut", "businessId": biz_id, "kind": "product", "name": "Cold-Pressed Groundnut Oil",
            "aliases": ["groundnut oil", "kadalai ennai", "கடலை எண்ணெய்"], "category": "Oils & Ghee",
            "sku": "RET-108", "hsnOrSac": "1508", "unit": "litre",
            "purchaseCost": 165, "sellingPrice": 195, "gstRate": 5, "taxInclusive": True,
            "trackInventory": True, "stock": 0, "minStock": 5, "active": True,
            "createdAt": five_days, "updatedAt": today,
        },
    ]
    imap = {c["id"]: c for c in catalog}

    customers = [
        {
            "id": "cust_ravi", "businessId": biz_id, "name": "Ravi Kumar", "phone": "98401 22110",
            "email": "ravi.k@example.in", "address": "24 Thillai Nagar, Trichy", "state": "Tamil Nadu",
            "openingBalance": 0, "outstanding": 1250, "creditLimit": 5000,
            "notes": "Regular monthly household customer", "createdAt": iso_offset(-85),
        },
        {
            "id": "cust_anitha", "businessId": biz_id, "name": "Anitha Lakshmi", "phone": "97890 54321",
            "address": "11 Srirangam East, Trichy", "state": "Tamil Nadu",
            "openingBalance": 0, "outstanding": 0, "createdAt": iso_offset(-70),
        },
        {
            "id": "cust_senthil", "businessId": biz_id, "name": "Senthil Nathan", "phone": "94431 77889",
            "address": "88 KK Nagar, Trichy", "state": "Tamil Nadu",
            "openingBalance": 0, "outstanding": 420, "creditLimit": 3000, "createdAt": iso_offset(-60),
        },
    ]

    suppliers = [
        {
            "id": "sup_murugan", "businessId": biz_id, "name": "Murugan Agro Suppliers",
            "phone": "98422 66100", "email": "murugan.agro@example.in",
            "address": "Gandhi Market Wholesale Yard, Trichy", "state": "Tamil Nadu",
            "gstin": "33AAAFM4412K1Z5", "openingBalance": 0, "outstanding": 4500,
            "notes": "Primary grains & oil supplier", "createdAt": iso_offset(-88),
        },
        {
            "id": "sup_kaveri", "businessId": biz_id, "name": "Kaveri FMCG Distributors",
            "phone": "98940 31209", "address": "45 Anna Salai, Trichy", "state": "Tamil Nadu",
            "gstin": "33AABCK9912M1Z2", "openingBalance": 0, "outstanding": 0, "createdAt": iso_offset(-80),
        },
    ]

    sales: List[Dict[str, Any]] = []

    # 28 bills today summing to EXACTLY ₹8,500
    for i in range(1, 27):
        li = _make_line(f"ret_li_t_{i}", imap["ret_rice"], 4)  # 4 * 60 = 240
        sales.append({
            "id": f"ret_inv_t_{i}", "businessId": biz_id,
            "invoiceNumber": f"KM-R-{100 + i:04d}", "date": today,
            "createdAt": f"{today}T{9 + i // 3:02d}:{(i * 7) % 60:02d}:00",
            "customerId": "cust_anitha" if i % 5 == 0 else None,
            "customerName": "Anitha Lakshmi" if i % 5 == 0 else "Walk-in Customer",
            "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
            "items": [li], "subtotal": li["taxableAmount"], "discountTotal": 0,
            "taxTotal": 0, "cgstTotal": 0, "sgstTotal": 0, "igstTotal": 0,
            "grandTotal": 240, "paidAmount": 240, "balanceDue": 0,
            "paymentMethod": "upi" if i % 3 == 0 else "cash", "status": "paid",
            "staffId": "stf_ret_2", "staffName": "Priya Dharshini",
        })

    # Bill #27 today = ₹260
    b27 = [
        _make_line("ret_li_t27_1", imap["ret_sugar"], 4),
        _make_line("ret_li_t27_2", imap["ret_soap"], 2),
    ]
    b27_cgst = round(sum(x["cgstAmount"] for x in b27), 2)
    b27_sgst = round(sum(x["sgstAmount"] for x in b27), 2)
    sales.append({
        "id": "ret_inv_t_27", "businessId": biz_id, "invoiceNumber": "KM-R-0127",
        "date": today, "createdAt": f"{today}T16:15:00",
        "customerId": "cust_anitha", "customerName": "Anitha Lakshmi",
        "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
        "items": b27, "subtotal": round(sum(x["taxableAmount"] for x in b27), 2),
        "discountTotal": 0, "taxTotal": round(b27_cgst + b27_sgst, 2),
        "cgstTotal": b27_cgst, "sgstTotal": b27_sgst, "igstTotal": 0,
        "grandTotal": 260, "paidAmount": 260, "balanceDue": 0,
        "paymentMethod": "upi", "status": "paid",
        "staffId": "stf_ret_1", "staffName": "Rajesh Kumar",
    })

    # Bill #28 today = ₹2,000 (Ravi Kumar paid ₹750, balanceDue ₹1,250)
    b28 = [
        _make_line("ret_li_t28_1", imap["ret_rice"], 10),
        _make_line("ret_li_t28_2", imap["ret_oil"], 5),
        _make_line("ret_li_t28_3", imap["ret_tea"], 2),
        _make_line("ret_li_t28_4", imap["ret_soap"], 2),
    ]
    b28_cgst = round(sum(x["cgstAmount"] for x in b28), 2)
    b28_sgst = round(sum(x["sgstAmount"] for x in b28), 2)
    sales.append({
        "id": "ret_inv_t_28", "businessId": biz_id, "invoiceNumber": "KM-R-0128",
        "date": today, "createdAt": f"{today}T17:40:00",
        "customerId": "cust_ravi", "customerName": "Ravi Kumar",
        "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
        "items": b28, "subtotal": round(sum(x["taxableAmount"] for x in b28), 2),
        "discountTotal": 0, "taxTotal": round(b28_cgst + b28_sgst, 2),
        "cgstTotal": b28_cgst, "sgstTotal": b28_sgst, "igstTotal": 0,
        "grandTotal": 2000, "paidAmount": 750, "balanceDue": 1250,
        "paymentMethod": "upi", "status": "partial",
        "staffId": "stf_ret_1", "staffName": "Rajesh Kumar",
        "notes": "Partial UPI payment ₹750; ₹1,250 Khata balance",
    })

    # Yesterday: 12 bills × ₹600 = ₹7,200
    for y in range(1, 13):
        li = _make_line(f"ret_li_y_{y}", imap["ret_rice"], 10)
        sales.append({
            "id": f"ret_inv_y_{y}", "businessId": biz_id,
            "invoiceNumber": f"KM-R-{80 + y:04d}", "date": yesterday,
            "createdAt": f"{yesterday}T{10 + y // 2:02d}:20:00",
            "customerName": "Walk-in Customer", "placeOfSupply": "Tamil Nadu",
            "isInterstate": False, "isGstInvoice": True, "items": [li],
            "subtotal": li["taxableAmount"], "discountTotal": 0,
            "taxTotal": 0, "cgstTotal": 0, "sgstTotal": 0, "igstTotal": 0,
            "grandTotal": 600, "paidAmount": 600, "balanceDue": 0,
            "paymentMethod": "upi" if y % 2 == 0 else "cash", "status": "paid",
            "staffId": "stf_ret_2", "staffName": "Priya Dharshini",
        })

    # Senthil ₹420 unpaid bill 2 days ago
    old_li = _make_line("ret_li_old_1", imap["ret_oil"], 3)
    sales.append({
        "id": "ret_inv_old_1", "businessId": biz_id, "invoiceNumber": "KM-R-0075",
        "date": two_days, "createdAt": f"{two_days}T14:10:00",
        "customerId": "cust_senthil", "customerName": "Senthil Nathan",
        "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
        "items": [old_li], "subtotal": old_li["taxableAmount"], "discountTotal": 0,
        "taxTotal": round(old_li["cgstAmount"] + old_li["sgstAmount"], 2),
        "cgstTotal": old_li["cgstAmount"], "sgstTotal": old_li["sgstAmount"], "igstTotal": 0,
        "grandTotal": 420, "paidAmount": 0, "balanceDue": 420,
        "paymentMethod": "credit", "status": "unpaid",
    })

    # 90-day historical retail bills (days -4 down to -89, every 3 days)
    for d_idx, d_off in enumerate(range(-4, -90, -3), start=1):
        hist_date = iso_offset(d_off)
        item = imap["ret_rice"] if d_idx % 2 == 0 else imap["ret_wheat"]
        qty = 8 + (d_idx % 5) * 2
        li = _make_line(f"ret_li_hist_{d_idx}", item, qty)
        sales.append({
            "id": f"ret_inv_hist_{d_idx}", "businessId": biz_id,
            "invoiceNumber": f"KM-R-{10 + d_idx:04d}", "date": hist_date,
            "createdAt": f"{hist_date}T13:00:00",
            "customerId": "cust_ravi" if d_idx % 4 == 0 else None,
            "customerName": "Ravi Kumar" if d_idx % 4 == 0 else "Walk-in Customer",
            "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
            "items": [li], "subtotal": li["taxableAmount"], "discountTotal": 0,
            "taxTotal": 0, "cgstTotal": 0, "sgstTotal": 0, "igstTotal": 0,
            "grandTotal": li["totalAmount"], "paidAmount": li["totalAmount"], "balanceDue": 0,
            "paymentMethod": "cash" if d_idx % 2 == 0 else "upi", "status": "paid",
            "staffId": "stf_ret_1", "staffName": "Rajesh Kumar",
        })

    purchases = [
        {
            "id": "ret_pur_1", "businessId": biz_id, "purchaseNumber": "PO-R-0041",
            "kind": "purchase_invoice", "date": two_days, "createdAt": f"{two_days}T11:00:00",
            "supplierId": "sup_murugan", "supplierName": "Murugan Agro Suppliers",
            "supplierInvoiceNo": "MAS/26-27/114",
            "items": [
                {"id": "pli_1", "itemId": "ret_rice", "name": "Ponni Rice", "unit": "kg", "quantity": 100, "unitCost": 48, "gstRate": 0, "taxAmount": 0, "totalAmount": 4800},
                {"id": "pli_2", "itemId": "ret_oil", "name": "Cooking Oil (Sunflower)", "unit": "litre", "quantity": 38, "unitCost": 117.78, "gstRate": 5, "taxAmount": 224.36, "totalAmount": 4700},
            ],
            "subtotal": 9275.64, "taxTotal": 224.36, "grandTotal": 9500,
            "paidAmount": 5000, "balanceDue": 4500, "paymentMethod": "bank", "status": "partial",
            "notes": "₹5,000 paid via NEFT; ₹4,500 pending payable",
        },
        {
            "id": "ret_pur_hist_1", "businessId": biz_id, "purchaseNumber": "PO-R-0032",
            "kind": "purchase_invoice", "date": iso_offset(-35), "createdAt": f"{iso_offset(-35)}T10:30:00",
            "supplierId": "sup_kaveri", "supplierName": "Kaveri FMCG Distributors",
            "supplierInvoiceNo": "KFD/26/880",
            "items": [
                {"id": "pli_h1", "itemId": "ret_soap", "name": "Herbal Bath Soap", "unit": "packet", "quantity": 60, "unitCost": 30, "gstRate": 18, "taxAmount": 324, "totalAmount": 2124},
            ],
            "subtotal": 1800, "taxTotal": 324, "grandTotal": 2124,
            "paidAmount": 2124, "balanceDue": 0, "paymentMethod": "bank", "status": "paid",
        },
    ]

    expenses = [
        {"id": "exp_ret_1", "businessId": biz_id, "date": today, "createdAt": f"{today}T10:30:00", "category": "Transport", "description": "Auto delivery & loading charges", "amount": 350, "paymentMethod": "cash"},
        {"id": "exp_ret_2", "businessId": biz_id, "date": today, "createdAt": f"{today}T13:15:00", "category": "Packaging", "description": "Carry bags & thermal billing rolls", "amount": 500, "paymentMethod": "cash"},
        {"id": "exp_ret_3", "businessId": biz_id, "date": five_days, "createdAt": f"{five_days}T11:00:00", "category": "Rent", "description": "Monthly shop rent", "amount": 12000, "paymentMethod": "bank"},
        {"id": "exp_ret_4", "businessId": biz_id, "date": two_days, "createdAt": f"{two_days}T15:00:00", "category": "Electricity", "description": "TNEB commercial power bill", "amount": 1850, "paymentMethod": "upi"},
        {"id": "exp_ret_5", "businessId": biz_id, "date": iso_offset(-35), "createdAt": f"{iso_offset(-35)}T11:00:00", "category": "Rent", "description": "Previous month shop rent", "amount": 12000, "paymentMethod": "bank"},
        {"id": "exp_ret_6", "businessId": biz_id, "date": iso_offset(-65), "createdAt": f"{iso_offset(-65)}T11:00:00", "category": "Rent", "description": "Prior quarter shop rent", "amount": 12000, "paymentMethod": "bank"},
    ]

    return {
        "profile": {
            "id": biz_id,
            "name": "Sri Annapoorna General Store",
            "ownerName": "Rajesh Kumar",
            "honorific": "anna",
            "businessType": "retail",
            "address": "42 Big Bazaar Street, Trichy 620008",
            "state": "Tamil Nadu",
            "phone": "98400 11223",
            "email": "billing@annapoornamart.in",
            "preferredLanguage": "tanglish",
            "currencySymbol": "₹",
            "currencyCode": "INR",
            "financialYear": "2026-27",
            "gstRegistered": True,
            "gstin": "33AAACS8812F1Z9",
            "invoicePrefix": "KM-R",
            "quotationPrefix": "QT-R",
            "enabledModules": default_modules("retail"),
            "units": ["kg", "g", "litre", "ml", "packet", "pcs", "box", "dozen"],
            "voiceSettings": {
                "rate": 0.97, "pitch": 1.02, "volume": 1.0, "autoSpeak": True,
                "continuousConversation": False, "micSensitivity": "balanced",
                "femaleVoiceId": "ta-IN-PallaviNeural", "smartShopMode": False,
                "wakePhrase": "Hey KuralMozhi",
            },
            "securitySettings": {
                "requireConfirmationForFinance": True, "requirePinForSettings": False, "demoPin": "1234",
            },
            "isDemo": True,
            "onboardingCompleted": True,
        },
        "catalog": catalog,
        "customers": customers,
        "suppliers": suppliers,
        "sales": sales,
        "quotations": [
            {
                "id": "quo_ret_1", "businessId": biz_id, "quotationNumber": "QT-R-0012",
                "date": yesterday, "validUntil": iso_offset(7),
                "customerId": "cust_ravi", "customerName": "Ravi Kumar", "placeOfSupply": "Tamil Nadu",
                "items": [
                    _make_line("qli_1", imap["ret_rice"], 25),
                    _make_line("qli_2", imap["ret_oil"], 5),
                ],
                "subtotal": 2166.67, "discountTotal": 0, "taxTotal": 33.33, "grandTotal": 2200,
                "status": "sent", "notes": "Family function bulk grocery quote",
                "createdAt": f"{yesterday}T16:00:00",
            }
        ],
        "purchases": purchases,
        "stockMovements": [
            {"id": "sm_ret_1", "businessId": biz_id, "itemId": "ret_rice", "itemName": "Ponni Rice", "date": two_days, "createdAt": f"{two_days}T11:05:00", "type": "purchase", "quantityDelta": 100, "balanceAfter": 164, "referenceId": "ret_pur_1", "reason": "Restocked from Murugan Agro Suppliers"},
            {"id": "sm_ret_2", "businessId": biz_id, "itemId": "ret_rice", "itemName": "Ponni Rice", "date": today, "createdAt": f"{today}T17:40:00", "type": "sale", "quantityDelta": -114, "balanceAfter": 50, "reason": "Daily retail sales reconciliation"},
            {"id": "sm_ret_3", "businessId": biz_id, "itemId": "ret_sugar", "itemName": "Refined Sugar", "date": today, "createdAt": f"{today}T16:15:00", "type": "sale", "quantityDelta": -4, "balanceAfter": 5, "referenceId": "ret_inv_t_27", "reason": "Bill KM-R-0127 (Low stock triggered)"},
        ],
        "payments": [
            {"id": "pay_ret_1", "businessId": biz_id, "date": today, "createdAt": f"{today}T17:40:00", "direction": "incoming", "partyType": "customer", "partyId": "cust_ravi", "partyName": "Ravi Kumar", "amount": 750, "method": "upi", "referenceNo": "UPI-66120988", "allocatedInvoiceId": "ret_inv_t_28", "notes": "Partial payment against KM-R-0128"},
            {"id": "pay_ret_2", "businessId": biz_id, "date": two_days, "createdAt": f"{two_days}T12:15:00", "direction": "outgoing", "partyType": "supplier", "partyId": "sup_murugan", "partyName": "Murugan Agro Suppliers", "amount": 5000, "method": "bank", "referenceNo": "NEFT-990124", "notes": "Part payment for MAS/26-27/114"},
        ],
        "incomes": [
            {"id": "inc_ret_1", "businessId": biz_id, "date": yesterday, "createdAt": f"{yesterday}T18:30:00", "category": "commission", "title": "FMCG Display Incentive", "amount": 650, "paymentMethod": "upi", "notes": "Monthly shelf display bonus"},
        ],
        "expenses": expenses,
        "journalEntries": [
            {
                "id": "je_ret_open", "businessId": biz_id, "date": five_days, "createdAt": f"{five_days}T09:00:00",
                "referenceType": "opening", "narration": "Opening Cash & Bank Capital",
                "lines": [
                    {"accountCode": "1001", "accountName": "Cash in Hand", "accountType": "Asset", "debit": 25000, "credit": 0},
                    {"accountCode": "1002", "accountName": "Indian Bank Current A/c", "accountType": "Asset", "debit": 85000, "credit": 0},
                    {"accountCode": "3001", "accountName": "Owner Capital", "accountType": "Equity", "debit": 0, "credit": 110000},
                ],
            },
            {
                "id": "je_ret_sales_today", "businessId": biz_id, "date": today, "createdAt": f"{today}T17:40:00",
                "referenceType": "sale", "narration": "Today Retail Sales Summary (28 Bills)",
                "lines": [
                    {"accountCode": "1001", "accountName": "Cash in Hand", "accountType": "Asset", "debit": 4320, "credit": 0},
                    {"accountCode": "1002", "accountName": "Indian Bank Current A/c", "accountType": "Asset", "debit": 2930, "credit": 0},
                    {"accountCode": "1101", "accountName": "Accounts Receivable", "accountType": "Asset", "debit": 1250, "credit": 0, "partyId": "cust_ravi"},
                    {"accountCode": "4001", "accountName": "Sales Revenue", "accountType": "Income", "debit": 0, "credit": 8500},
                ],
            },
            {
                "id": "je_ret_pur_1", "businessId": biz_id, "date": two_days, "createdAt": f"{two_days}T11:00:00",
                "referenceType": "purchase", "referenceId": "ret_pur_1", "narration": "Purchase from Murugan Agro Suppliers",
                "lines": [
                    {"accountCode": "5001", "accountName": "Purchases & Stock", "accountType": "Expense", "debit": 9500, "credit": 0},
                    {"accountCode": "1002", "accountName": "Indian Bank Current A/c", "accountType": "Asset", "debit": 0, "credit": 5000},
                    {"accountCode": "2001", "accountName": "Accounts Payable", "accountType": "Liability", "debit": 0, "credit": 4500, "partyId": "sup_murugan"},
                ],
            },
            {
                "id": "je_ret_exp_today", "businessId": biz_id, "date": today, "createdAt": f"{today}T13:15:00",
                "referenceType": "expense", "narration": "Today Transport & Packaging Expenses",
                "lines": [
                    {"accountCode": "5101", "accountName": "Operating Expenses", "accountType": "Expense", "debit": 850, "credit": 0},
                    {"accountCode": "1001", "accountName": "Cash in Hand", "accountType": "Asset", "debit": 0, "credit": 850},
                ],
            },
        ],
        "cashBankAccounts": [
            {"id": "cb_ret_cash", "businessId": biz_id, "name": "Shop Cash Drawer", "kind": "cash", "openingBalance": 25000, "currentBalance": 28470, "dayOpenedDate": today, "dayOpeningBalance": 24500},
            {"id": "cb_ret_bank", "businessId": biz_id, "name": "Indian Bank Current A/c", "kind": "bank", "accountNumberMasked": "•••• 4821", "openingBalance": 85000, "currentBalance": 82930},
        ],
        "cashBankTransactions": [
            {"id": "cbt_ret_1", "businessId": biz_id, "accountId": "cb_ret_cash", "date": today, "createdAt": f"{today}T13:15:00", "type": "out", "amount": 850, "description": "Today Transport & Packaging Expenses", "referenceType": "expense"},
            {"id": "cbt_ret_2", "businessId": biz_id, "accountId": "cb_ret_bank", "date": today, "createdAt": f"{today}T17:40:00", "type": "in", "amount": 750, "description": "UPI Receipt from Ravi Kumar", "referenceType": "payment"},
        ],
        "staff": [
            {"id": "stf_ret_1", "businessId": biz_id, "name": "Rajesh Kumar", "role": "Owner", "phone": "98400 11223", "email": "rajesh@annapoornamart.in", "active": True, "permissions": ["all"], "joinedAt": iso_offset(-90)},
            {"id": "stf_ret_2", "businessId": biz_id, "name": "Priya Dharshini", "role": "Cashier", "phone": "97901 44556", "active": True, "permissions": ["sales_billing", "customers", "inventory_read"], "joinedAt": iso_offset(-90)},
        ],
        "reminders": [
            {"id": "rem_ret_1", "businessId": biz_id, "type": "low_stock", "title": "Low Stock: Refined Sugar (5 kg left)", "description": "Below minimum threshold of 10 kg. Reorder from Murugan Agro Suppliers.", "dueDate": today, "recurring": "none", "status": "active", "severity": "warning", "relatedId": "ret_sugar", "createdAt": today},
            {"id": "rem_ret_2", "businessId": biz_id, "type": "customer_payment", "title": "Collect ₹1,250 from Ravi Kumar", "description": "Pending balance for invoice KM-R-0128.", "dueDate": iso_offset(2), "recurring": "none", "status": "active", "severity": "info", "relatedId": "cust_ravi", "createdAt": today},
            {"id": "rem_ret_3", "businessId": biz_id, "type": "gst", "title": "Monthly GSTR-1 Preparation Due", "description": "Review outward supplies before the 11th of next month.", "dueDate": iso_offset(10), "recurring": "monthly", "status": "active", "severity": "info", "createdAt": today},
        ],
        "auditLogs": [
            {"id": "aud_ret_1", "businessId": biz_id, "timestamp": f"{today}T09:00:00", "actor": "Rajesh Kumar", "channel": "system", "action": "SQLite Demo Seed Initialized", "module": "security", "details": "Seeded 90-day history + reconciled 28 today bills (₹8,500) & 12 yesterday bills (₹7,200)."},
        ],
    }


def _build_service_seed() -> Dict[str, Any]:
    biz_id = "demo_service"
    today = iso_offset(0)
    yesterday = iso_offset(-1)
    four_days = iso_offset(-4)
    catalog = [
        {"id": "srv_install", "businessId": biz_id, "kind": "service", "name": "Smart AC & Inverter Installation", "aliases": ["installation", "install", "ac installation", "installation charge"], "category": "Installation", "hsnOrSac": "998719", "unit": "service", "purchaseCost": 450, "sellingPrice": 1500, "gstRate": 18, "taxInclusive": False, "trackInventory": False, "stock": 0, "minStock": 0, "active": True, "createdAt": four_days, "updatedAt": today},
        {"id": "srv_maint", "businessId": biz_id, "kind": "service", "name": "Annual Preventive Maintenance", "aliases": ["maintenance", "maintenance service", "amc", "servicing"], "category": "Maintenance", "hsnOrSac": "998717", "unit": "visit", "purchaseCost": 300, "sellingPrice": 1200, "gstRate": 18, "taxInclusive": False, "trackInventory": False, "stock": 0, "minStock": 0, "active": True, "createdAt": four_days, "updatedAt": today},
        {"id": "srv_consult", "businessId": biz_id, "kind": "service", "name": "Technical Site Consultation", "aliases": ["consultation", "site visit", "consulting"], "category": "Consultation", "hsnOrSac": "998314", "unit": "hour", "purchaseCost": 0, "sellingPrice": 800, "gstRate": 18, "taxInclusive": False, "trackInventory": False, "stock": 0, "minStock": 0, "active": True, "createdAt": four_days, "updatedAt": today},
    ]
    li1 = _make_line("s_li_1", catalog[0], 2)
    li1_tot = round(li1["taxableAmount"] * 1.18, 2)
    li1["cgstAmount"] = round((li1_tot - li1["taxableAmount"]) / 2, 2)
    li1["sgstAmount"] = round(li1_tot - li1["taxableAmount"] - li1["cgstAmount"], 2)
    li1["totalAmount"] = li1_tot

    li2 = _make_line("s_li_2", catalog[1], 2)
    li2_tot = round(li2["taxableAmount"] * 1.18, 2)
    li2["cgstAmount"] = round((li2_tot - li2["taxableAmount"]) / 2, 2)
    li2["sgstAmount"] = round(li2_tot - li2["taxableAmount"] - li2["cgstAmount"], 2)
    li2["totalAmount"] = li2_tot

    sales = [
        {
            "id": "srv_inv_1", "businessId": biz_id, "invoiceNumber": "KM-S-0201",
            "date": today, "createdAt": f"{today}T11:30:00", "customerId": "cust_srv_1",
            "customerName": "Meena Clinics", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
            "items": [li1], "subtotal": li1["taxableAmount"], "discountTotal": 0,
            "taxTotal": round(li1["cgstAmount"] + li1["sgstAmount"], 2),
            "cgstTotal": li1["cgstAmount"], "sgstTotal": li1["sgstAmount"], "igstTotal": 0,
            "grandTotal": li1["totalAmount"], "paidAmount": 0, "balanceDue": li1["totalAmount"],
            "paymentMethod": "credit", "status": "unpaid", "staffId": "stf_srv_1", "staffName": "Karthik Subramanian",
        },
        {
            "id": "srv_inv_2", "businessId": biz_id, "invoiceNumber": "KM-S-0200",
            "date": yesterday, "createdAt": f"{yesterday}T15:10:00", "customerId": "cust_srv_2",
            "customerName": "Arvind Residency", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
            "items": [li2], "subtotal": li2["taxableAmount"], "discountTotal": 0,
            "taxTotal": round(li2["cgstAmount"] + li2["sgstAmount"], 2),
            "cgstTotal": li2["cgstAmount"], "sgstTotal": li2["sgstAmount"], "igstTotal": 0,
            "grandTotal": li2["totalAmount"], "paidAmount": li2["totalAmount"], "balanceDue": 0,
            "paymentMethod": "upi", "status": "paid", "staffId": "stf_srv_1", "staffName": "Karthik Subramanian",
        },
    ]
    # Add 90-day history for service business
    for idx, off in enumerate(range(-10, -88, -15), start=1):
        hd = iso_offset(off)
        li_h = _make_line(f"s_li_h_{idx}", catalog[idx % 3], 1)
        sales.append({
            "id": f"srv_inv_h_{idx}", "businessId": biz_id, "invoiceNumber": f"KM-S-{180 + idx:04d}",
            "date": hd, "createdAt": f"{hd}T12:00:00", "customerId": "cust_srv_2",
            "customerName": "Arvind Residency", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True,
            "items": [li_h], "subtotal": li_h["taxableAmount"], "discountTotal": 0,
            "taxTotal": 0, "cgstTotal": 0, "sgstTotal": 0, "igstTotal": 0,
            "grandTotal": li_h["totalAmount"], "paidAmount": li_h["totalAmount"], "balanceDue": 0,
            "paymentMethod": "upi", "status": "paid",
        })

    return {
        "profile": {
            "id": biz_id, "name": "Kural Tech & Home Services", "ownerName": "Karthik Subramanian",
            "honorific": "sir", "businessType": "service", "address": "18 Crosscut Road, Coimbatore 641012",
            "state": "Tamil Nadu", "phone": "98422 90123", "email": "desk@kuralservices.in",
            "preferredLanguage": "en", "currencySymbol": "₹", "currencyCode": "INR",
            "financialYear": "2026-27", "gstRegistered": True, "gstin": "33AAACK9901H1Z7",
            "invoicePrefix": "KM-S", "quotationPrefix": "QT-S",
            "enabledModules": default_modules("service"),
            "units": ["service", "hour", "visit", "job", "project"],
            "voiceSettings": {"rate": 0.97, "pitch": 1.02, "volume": 1.0, "autoSpeak": True, "continuousConversation": False, "micSensitivity": "balanced", "femaleVoiceId": "en-IN-NeerjaNeural", "smartShopMode": False, "wakePhrase": "Hey KuralMozhi"},
            "securitySettings": {"requireConfirmationForFinance": True, "requirePinForSettings": False, "demoPin": "1234"},
            "isDemo": True, "onboardingCompleted": True,
        },
        "catalog": catalog,
        "customers": [
            {"id": "cust_srv_1", "businessId": biz_id, "name": "Meena Clinics", "phone": "98409 88776", "address": "RS Puram, Coimbatore", "state": "Tamil Nadu", "gstin": "33AAACM7721Q1Z4", "openingBalance": 0, "outstanding": li1["totalAmount"], "createdAt": four_days},
            {"id": "cust_srv_2", "businessId": biz_id, "name": "Arvind Residency", "phone": "94421 33445", "address": "Race Course Road, Coimbatore", "state": "Tamil Nadu", "openingBalance": 0, "outstanding": 0, "createdAt": four_days},
        ],
        "suppliers": [
            {"id": "sup_srv_1", "businessId": biz_id, "name": "Coimbatore Electrical Spares", "phone": "98430 12908", "address": "Town Hall, Coimbatore", "state": "Tamil Nadu", "openingBalance": 0, "outstanding": 1800, "createdAt": four_days},
        ],
        "sales": sales,
        "quotations": [
            {"id": "quo_srv_1", "businessId": biz_id, "quotationNumber": "QT-S-0045", "date": today, "validUntil": iso_offset(14), "customerId": "cust_srv_2", "customerName": "Arvind Residency", "placeOfSupply": "Tamil Nadu", "items": [_make_line("q_s_1", catalog[1], 4)], "subtotal": 4800, "discountTotal": 0, "taxTotal": 864, "grandTotal": 5664, "status": "accepted", "notes": "Quarterly AMC quotation for 4 units", "createdAt": f"{today}T10:00:00"},
        ],
        "purchases": [], "stockMovements": [],
        "payments": [{"id": "pay_srv_1", "businessId": biz_id, "date": yesterday, "createdAt": f"{yesterday}T15:10:00", "direction": "incoming", "partyType": "customer", "partyId": "cust_srv_2", "partyName": "Arvind Residency", "amount": li2["totalAmount"], "method": "upi", "referenceNo": "UPI-5520193", "allocatedInvoiceId": "srv_inv_2"}],
        "incomes": [],
        "expenses": [{"id": "exp_srv_1", "businessId": biz_id, "date": today, "createdAt": f"{today}T09:45:00", "category": "Fuel", "description": "Technician field travel fuel", "amount": 600, "paymentMethod": "upi"}],
        "journalEntries": [],
        "cashBankAccounts": [
            {"id": "cb_srv_cash", "businessId": biz_id, "name": "Petty Cash", "kind": "cash", "openingBalance": 8000, "currentBalance": 8000},
            {"id": "cb_srv_bank", "businessId": biz_id, "name": "HDFC Business Bank", "kind": "bank", "accountNumberMasked": "•••• 9021", "openingBalance": 120000, "currentBalance": 122232},
        ],
        "cashBankTransactions": [],
        "staff": [{"id": "stf_srv_1", "businessId": biz_id, "name": "Karthik Subramanian", "role": "Owner", "phone": "98422 90123", "active": True, "permissions": ["all"], "joinedAt": four_days}],
        "reminders": [{"id": "rem_srv_1", "businessId": biz_id, "type": "customer_payment", "title": f"Pending Service Payment: Meena Clinics (₹{li1['totalAmount']})", "description": "Follow up on KM-S-0201 installation invoice.", "dueDate": today, "recurring": "none", "status": "active", "severity": "warning", "createdAt": today}],
        "auditLogs": [],
    }


def _build_wholesale_seed() -> Dict[str, Any]:
    biz_id = "demo_wholesale"
    today = iso_offset(0)
    yesterday = iso_offset(-1)
    six_days = iso_offset(-6)
    catalog = [
        {"id": "wh_rice_bag", "businessId": biz_id, "kind": "product", "name": "Ponni Rice 25kg Sack", "aliases": ["rice sack", "rice bag", "arisi moodai", "rice"], "category": "Bulk Grains", "sku": "WH-01", "hsnOrSac": "1006", "unit": "bag", "purchaseCost": 1180, "sellingPrice": 1350, "gstRate": 0, "taxInclusive": True, "trackInventory": True, "stock": 140, "minStock": 30, "active": True, "createdAt": six_days, "updatedAt": today},
        {"id": "wh_oil_tin", "businessId": biz_id, "kind": "product", "name": "Refined Oil 15L Tin", "aliases": ["oil tin", "15l oil", "ennai tin"], "category": "Bulk Oils", "sku": "WH-02", "hsnOrSac": "1512", "unit": "tin", "purchaseCost": 1750, "sellingPrice": 1980, "gstRate": 5, "taxInclusive": True, "trackInventory": True, "stock": 48, "minStock": 15, "active": True, "createdAt": six_days, "updatedAt": today},
        {"id": "wh_sugar_bag", "businessId": biz_id, "kind": "product", "name": "Crystal Sugar 50kg Bag", "aliases": ["sugar bag", "sugar sack", "cheeni"], "category": "Bulk Grains", "sku": "WH-03", "hsnOrSac": "1701", "unit": "bag", "purchaseCost": 1920, "sellingPrice": 2150, "gstRate": 5, "taxInclusive": True, "trackInventory": True, "stock": 12, "minStock": 20, "active": True, "createdAt": six_days, "updatedAt": today},
    ]
    li1 = _make_line("wh_li_1", catalog[0], 20)
    li2 = _make_line("wh_li_2", catalog[1], 10)
    return {
        "profile": {
            "id": biz_id, "name": "Kaveri Agro Wholesale Traders", "ownerName": "Selvamuthu P",
            "honorific": "boss", "businessType": "wholesale", "address": "102 East Masi Street, Madurai 625001",
            "state": "Tamil Nadu", "phone": "98421 77001", "email": "orders@kaveriwholesale.in",
            "preferredLanguage": "tanglish", "currencySymbol": "₹", "currencyCode": "INR",
            "financialYear": "2026-27", "gstRegistered": True, "gstin": "33AAAFK6291D1Z3",
            "invoicePrefix": "KM-W", "quotationPrefix": "QT-W",
            "enabledModules": default_modules("wholesale"),
            "units": ["bag", "tin", "box", "kg", "quintal", "ton"],
            "voiceSettings": {"rate": 0.97, "pitch": 1.02, "volume": 1.0, "autoSpeak": True, "continuousConversation": False, "micSensitivity": "balanced", "femaleVoiceId": "ta-IN-PallaviNeural", "smartShopMode": False, "wakePhrase": "Hey KuralMozhi"},
            "securitySettings": {"requireConfirmationForFinance": True, "requirePinForSettings": False, "demoPin": "1234"},
            "isDemo": True, "onboardingCompleted": True,
        },
        "catalog": catalog,
        "customers": [
            {"id": "cust_wh_1", "businessId": biz_id, "name": "Lakshmi Supermarket Madurai", "phone": "98421 55100", "address": "Anna Nagar, Madurai", "state": "Tamil Nadu", "gstin": "33AAACL4512P1Z1", "openingBalance": 0, "outstanding": 18500, "creditLimit": 100000, "createdAt": six_days},
            {"id": "cust_wh_2", "businessId": biz_id, "name": "Bala Provision Traders", "phone": "94430 66211", "address": "Simmakkal, Madurai", "state": "Tamil Nadu", "openingBalance": 0, "outstanding": 6200, "createdAt": six_days},
        ],
        "suppliers": [
            {"id": "sup_wh_1", "businessId": biz_id, "name": "Thanjavur Modern Rice Mills", "phone": "98424 11900", "address": "Trichy Highway, Thanjavur", "state": "Tamil Nadu", "gstin": "33AAACT1120N1Z8", "openingBalance": 0, "outstanding": 24000, "createdAt": six_days},
        ],
        "sales": [
            {"id": "wh_inv_1", "businessId": biz_id, "invoiceNumber": "KM-W-0501", "date": today, "createdAt": f"{today}T10:20:00", "customerId": "cust_wh_1", "customerName": "Lakshmi Supermarket Madurai", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True, "items": [li1], "subtotal": li1["taxableAmount"], "discountTotal": 0, "taxTotal": 0, "cgstTotal": 0, "sgstTotal": 0, "igstTotal": 0, "grandTotal": 27000, "paidAmount": 8500, "balanceDue": 18500, "paymentMethod": "bank", "status": "partial"},
            {"id": "wh_inv_2", "businessId": biz_id, "invoiceNumber": "KM-W-0500", "date": yesterday, "createdAt": f"{yesterday}T16:45:00", "customerId": "cust_wh_2", "customerName": "Bala Provision Traders", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True, "items": [li2], "subtotal": li2["taxableAmount"], "discountTotal": 0, "taxTotal": round(li2["cgstAmount"] + li2["sgstAmount"], 2), "cgstTotal": li2["cgstAmount"], "sgstTotal": li2["sgstAmount"], "igstTotal": 0, "grandTotal": 19800, "paidAmount": 13600, "balanceDue": 6200, "paymentMethod": "bank", "status": "partial"},
        ],
        "quotations": [],
        "purchases": [{"id": "wh_pur_1", "businessId": biz_id, "purchaseNumber": "PO-W-0112", "kind": "purchase_invoice", "date": yesterday, "createdAt": f"{yesterday}T09:30:00", "supplierId": "sup_wh_1", "supplierName": "Thanjavur Modern Rice Mills", "items": [{"id": "wpl_1", "itemId": "wh_rice_bag", "name": "Ponni Rice 25kg Sack", "unit": "bag", "quantity": 50, "unitCost": 1180, "gstRate": 0, "taxAmount": 0, "totalAmount": 59000}], "subtotal": 59000, "taxTotal": 0, "grandTotal": 59000, "paidAmount": 35000, "balanceDue": 24000, "paymentMethod": "bank", "status": "partial"}],
        "stockMovements": [], "payments": [], "incomes": [],
        "expenses": [{"id": "exp_wh_1", "businessId": biz_id, "date": today, "createdAt": f"{today}T11:00:00", "category": "Transport", "description": "Tempo freight dispatch Madurai local", "amount": 2400, "paymentMethod": "cash"}],
        "journalEntries": [],
        "cashBankAccounts": [
            {"id": "cb_wh_cash", "businessId": biz_id, "name": "Wholesale Cash Desk", "kind": "cash", "openingBalance": 45000, "currentBalance": 42600},
            {"id": "cb_wh_bank", "businessId": biz_id, "name": "SBI Commercial Current A/c", "kind": "bank", "accountNumberMasked": "•••• 7730", "openingBalance": 320000, "currentBalance": 307100},
        ],
        "cashBankTransactions": [],
        "staff": [{"id": "stf_wh_1", "businessId": biz_id, "name": "Selvamuthu P", "role": "Owner", "phone": "98421 77001", "active": True, "permissions": ["all"], "joinedAt": six_days}],
        "reminders": [{"id": "rem_wh_1", "businessId": biz_id, "type": "low_stock", "title": "Low Stock: Crystal Sugar 50kg Bag (12 left)", "description": "Minimum reorder point is 20 bags.", "dueDate": today, "recurring": "none", "status": "active", "severity": "warning", "createdAt": today}],
        "auditLogs": [],
    }


def _build_manufacturing_seed() -> Dict[str, Any]:
    biz_id = "demo_manufacturing"
    today = iso_offset(0)
    yesterday = iso_offset(-1)
    five_days = iso_offset(-5)
    catalog = [
        {"id": "mfg_turmeric_raw", "businessId": biz_id, "kind": "product", "name": "Raw Erode Turmeric Fingers", "aliases": ["raw turmeric", "turmeric raw", "manjal"], "category": "Raw Material", "sku": "RM-01", "hsnOrSac": "0910", "unit": "kg", "purchaseCost": 135, "sellingPrice": 150, "gstRate": 5, "taxInclusive": True, "trackInventory": True, "stock": 220, "minStock": 50, "active": True, "createdAt": five_days, "updatedAt": today},
        {"id": "mfg_turmeric_pack", "businessId": biz_id, "kind": "product", "name": "Sakthi Pure Turmeric Powder 500g", "aliases": ["turmeric powder", "manjal thool", "turmeric pack"], "category": "Finished Goods", "sku": "FG-01", "hsnOrSac": "0910", "unit": "packet", "purchaseCost": 82, "sellingPrice": 120, "gstRate": 5, "taxInclusive": True, "trackInventory": True, "stock": 340, "minStock": 80, "active": True, "createdAt": five_days, "updatedAt": today},
        {"id": "mfg_masala_pack", "businessId": biz_id, "kind": "product", "name": "Sambar Masala 250g Box", "aliases": ["sambar masala", "masala box", "masala"], "category": "Finished Goods", "sku": "FG-02", "hsnOrSac": "0910", "unit": "box", "purchaseCost": 58, "sellingPrice": 95, "gstRate": 5, "taxInclusive": True, "trackInventory": True, "stock": 210, "minStock": 50, "active": True, "createdAt": five_days, "updatedAt": today},
    ]
    li1 = _make_line("mfg_li_1", catalog[1], 100)
    li2 = _make_line("mfg_li_2", catalog[2], 120)
    return {
        "profile": {
            "id": biz_id, "name": "Sakthi Foods & Spice Manufacturing", "ownerName": "Meenakshi Sundaram",
            "honorific": "madam", "businessType": "manufacturing", "address": "Plot 14, SIDCO Industrial Estate, Erode 638009",
            "state": "Tamil Nadu", "phone": "98427 11099", "email": "factory@sakthispices.in",
            "preferredLanguage": "en", "currencySymbol": "₹", "currencyCode": "INR",
            "financialYear": "2026-27", "gstRegistered": True, "gstin": "33AAACS5501M1Z2",
            "invoicePrefix": "KM-M", "quotationPrefix": "QT-M",
            "enabledModules": default_modules("manufacturing"),
            "units": ["kg", "packet", "box", "carton", "ton"],
            "voiceSettings": {"rate": 0.97, "pitch": 1.02, "volume": 1.0, "autoSpeak": True, "continuousConversation": False, "micSensitivity": "balanced", "femaleVoiceId": "en-IN-NeerjaNeural", "smartShopMode": False, "wakePhrase": "Hey KuralMozhi"},
            "securitySettings": {"requireConfirmationForFinance": True, "requirePinForSettings": False, "demoPin": "1234"},
            "isDemo": True, "onboardingCompleted": True,
        },
        "catalog": catalog,
        "customers": [{"id": "cust_mfg_1", "businessId": biz_id, "name": "Kongu Retail Chain", "phone": "98427 40120", "address": "Perundurai Road, Erode", "state": "Tamil Nadu", "gstin": "33AAACK2298B1Z6", "openingBalance": 0, "outstanding": 11400, "createdAt": five_days}],
        "suppliers": [{"id": "sup_mfg_1", "businessId": biz_id, "name": "Erode Turmeric Growers Co-op", "phone": "94433 88112", "address": "Erode Regulated Market", "state": "Tamil Nadu", "openingBalance": 0, "outstanding": 13500, "createdAt": five_days}],
        "sales": [
            {"id": "mfg_inv_1", "businessId": biz_id, "invoiceNumber": "KM-M-0311", "date": today, "createdAt": f"{today}T14:00:00", "customerId": "cust_mfg_1", "customerName": "Kongu Retail Chain", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True, "items": [li2], "subtotal": li2["taxableAmount"], "discountTotal": 0, "taxTotal": round(li2["cgstAmount"] + li2["sgstAmount"], 2), "cgstTotal": li2["cgstAmount"], "sgstTotal": li2["sgstAmount"], "igstTotal": 0, "grandTotal": 11400, "paidAmount": 0, "balanceDue": 11400, "paymentMethod": "credit", "status": "unpaid"},
            {"id": "mfg_inv_2", "businessId": biz_id, "invoiceNumber": "KM-M-0310", "date": yesterday, "createdAt": f"{yesterday}T12:30:00", "customerId": "cust_mfg_1", "customerName": "Kongu Retail Chain", "placeOfSupply": "Tamil Nadu", "isInterstate": False, "isGstInvoice": True, "items": [li1], "subtotal": li1["taxableAmount"], "discountTotal": 0, "taxTotal": round(li1["cgstAmount"] + li1["sgstAmount"], 2), "cgstTotal": li1["cgstAmount"], "sgstTotal": li1["sgstAmount"], "igstTotal": 0, "grandTotal": 12000, "paidAmount": 12000, "balanceDue": 0, "paymentMethod": "bank", "status": "paid"},
        ],
        "quotations": [],
        "purchases": [{"id": "mfg_pur_1", "businessId": biz_id, "purchaseNumber": "PO-M-0088", "kind": "purchase_invoice", "date": yesterday, "createdAt": f"{yesterday}T10:00:00", "supplierId": "sup_mfg_1", "supplierName": "Erode Turmeric Growers Co-op", "items": [{"id": "mpl_1", "itemId": "mfg_turmeric_raw", "name": "Raw Erode Turmeric Fingers", "unit": "kg", "quantity": 100, "unitCost": 135, "gstRate": 5, "taxAmount": 642.86, "totalAmount": 13500}], "subtotal": 12857.14, "taxTotal": 642.86, "grandTotal": 13500, "paidAmount": 0, "balanceDue": 13500, "paymentMethod": "credit", "status": "received"}],
        "stockMovements": [], "payments": [], "incomes": [],
        "expenses": [
            {"id": "exp_mfg_1", "businessId": biz_id, "date": today, "createdAt": f"{today}T10:00:00", "category": "Electricity", "description": "3-Phase Grinding Mill Power", "amount": 4200, "paymentMethod": "bank"},
            {"id": "exp_mfg_2", "businessId": biz_id, "date": yesterday, "createdAt": f"{yesterday}T17:00:00", "category": "Salary", "description": "Packing shift wages", "amount": 6500, "paymentMethod": "cash"},
        ],
        "journalEntries": [],
        "cashBankAccounts": [
            {"id": "cb_mfg_cash", "businessId": biz_id, "name": "Factory Cash Box", "kind": "cash", "openingBalance": 30000, "currentBalance": 23500},
            {"id": "cb_mfg_bank", "businessId": biz_id, "name": "Canara Industrial A/c", "kind": "bank", "accountNumberMasked": "•••• 3319", "openingBalance": 240000, "currentBalance": 247800},
        ],
        "cashBankTransactions": [],
        "staff": [
            {"id": "stf_mfg_1", "businessId": biz_id, "name": "Meenakshi Sundaram", "role": "Owner", "phone": "98427 11099", "active": True, "permissions": ["all"], "joinedAt": five_days},
            {"id": "stf_mfg_2", "businessId": biz_id, "name": "Suresh Babu", "role": "Manager", "phone": "98427 55210", "active": True, "permissions": ["purchases", "inventory", "sales_billing"], "joinedAt": five_days},
        ],
        "reminders": [], "auditLogs": [],
    }


def create_all_demo_snapshots() -> List[Dict[str, Any]]:
    return [
        _build_retail_seed(),
        _build_service_seed(),
        _build_wholesale_seed(),
        _build_manufacturing_seed(),
    ]


def create_fresh_demo_snapshot(business_id: str) -> Dict[str, Any]:
    for snap in create_all_demo_snapshots():
        if snap["profile"]["id"] == business_id:
            return snap
    return create_all_demo_snapshots()[0]


def ensure_demo_seeded(db: Session) -> None:
    repo = SQLBusinessRepository(db)
    existing = repo.list_business_ids()
    if existing:
        return
    try:
        for snap in create_all_demo_snapshots():
            repo.save_snapshot(snap, commit=False)
        db.commit()
    except IntegrityError:
        db.rollback()
