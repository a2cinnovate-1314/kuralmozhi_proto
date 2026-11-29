from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List


@dataclass(frozen=True)
class BusinessToolSpec:
    tool_id: str
    module: str
    description: str
    required_params: List[str]
    optional_params: List[str]
    required_permission: str
    requires_confirmation: bool


BUSINESS_TOOL_REGISTRY: List[BusinessToolSpec] = [
    # Dashboard Tools
    BusinessToolSpec("get_business_summary", "dashboard", "Get daily business KPI summary", [], ["date_range"], "dashboard", False),
    BusinessToolSpec("get_sales_summary", "dashboard", "Get today or yesterday sales total and bill count", [], ["day"], "dashboard", False),
    BusinessToolSpec("compare_sales", "dashboard", "Compare today's sales against yesterday", [], [], "dashboard", False),
    BusinessToolSpec("get_income_summary", "dashboard", "Get total active income", [], ["period"], "dashboard", False),
    BusinessToolSpec("get_expense_summary", "dashboard", "Get today or monthly expenses and top category", [], ["period"], "dashboard", False),
    BusinessToolSpec("get_pending_payments", "dashboard", "Get customer receivables and supplier payables", [], [], "dashboard", False),

    # Billing Tools
    BusinessToolSpec("create_invoice_draft", "sales_billing", "Initialize an empty invoice draft", [], ["customer_id"], "sales_billing", False),
    BusinessToolSpec("select_invoice_customer", "sales_billing", "Attach a customer to draft invoice", ["customer_name"], [], "sales_billing", False),
    BusinessToolSpec("add_invoice_item", "sales_billing", "Add one or more catalog items to draft invoice", ["items"], [], "sales_billing", False),
    BusinessToolSpec("update_invoice_item", "sales_billing", "Modify item quantity in draft invoice", ["item_name", "quantity"], [], "sales_billing", False),
    BusinessToolSpec("remove_invoice_item", "sales_billing", "Remove item from draft invoice", ["item_name"], [], "sales_billing", False),
    BusinessToolSpec("apply_discount", "sales_billing", "Apply percentage discount to draft invoice", ["discount_percent"], [], "sales_billing", False),
    BusinessToolSpec("calculate_invoice_total", "sales_billing", "Calculate current draft invoice total", [], [], "sales_billing", False),
    BusinessToolSpec("set_payment_method", "sales_billing", "Set payment method on draft invoice", ["payment_method"], [], "sales_billing", False),
    BusinessToolSpec("preview_invoice", "sales_billing", "Preview invoice details", [], ["invoice_id"], "sales_billing", False),
    BusinessToolSpec("confirm_invoice", "sales_billing", "Finalize invoice, record payment, reduce stock & post ledger", ["items"], ["customer_id", "payment_method"], "sales_billing", True),
    BusinessToolSpec("cancel_invoice_draft", "sales_billing", "Discard active draft invoice", [], [], "sales_billing", False),
    BusinessToolSpec("generate_invoice_pdf", "sales_billing", "Trigger printable PDF invoice view", [], ["invoice_id"], "sales_billing", False),
    BusinessToolSpec("prepare_invoice_return", "sales_billing", "Prepare sales return or invoice cancellation", ["invoice_id"], ["mode"], "sales_billing", True),

    # Product and Service Tools
    BusinessToolSpec("create_product", "products_services", "Create a physical product", ["name", "selling_price"], ["unit", "gst_rate"], "products_services", True),
    BusinessToolSpec("create_service", "products_services", "Create a non-stock service", ["name", "selling_price"], ["sac"], "products_services", True),
    BusinessToolSpec("update_product", "products_services", "Update product details", ["item_id"], ["selling_price"], "products_services", True),
    BusinessToolSpec("update_service", "products_services", "Update service charge or details", ["item_id"], ["selling_price"], "products_services", True),
    BusinessToolSpec("search_products", "products_services", "Search products by name or alias", ["query"], [], "products_services", False),
    BusinessToolSpec("search_services", "products_services", "Search services by name or alias", ["query"], [], "products_services", False),
    BusinessToolSpec("get_product_price", "products_services", "Check selling price of a product or service", ["item_name"], [], "products_services", False),
    BusinessToolSpec("update_product_price", "products_services", "Change product selling price", ["item_name", "price"], [], "products_services", True),

    # Inventory Tools
    BusinessToolSpec("get_inventory", "inventory", "List inventory valuation and stock summary", [], [], "inventory", False),
    BusinessToolSpec("get_product_stock", "inventory", "Get current stock for a product", ["item_name"], [], "inventory", False),
    BusinessToolSpec("get_low_stock", "inventory", "List products at or below minimum stock", [], [], "inventory", False),
    BusinessToolSpec("get_expiring_stock", "inventory", "List products with upcoming expiry dates", [], [], "inventory", False),
    BusinessToolSpec("prepare_stock_adjustment", "inventory", "Prepare stock-in, damaged, or reconciliation adjustment", ["item_id", "quantity", "type"], ["reason"], "inventory", True),
    BusinessToolSpec("confirm_stock_adjustment", "inventory", "Execute confirmed stock adjustment", ["token"], [], "inventory", True),
    BusinessToolSpec("get_stock_movements", "inventory", "Read stock movement history", [], ["item_id"], "inventory", False),

    # Purchase Tools
    BusinessToolSpec("create_purchase_draft", "purchases", "Start a new purchase entry or PO", [], ["supplier_id"], "purchases", False),
    BusinessToolSpec("add_purchase_item", "purchases", "Add item to purchase draft", ["item_name", "quantity"], ["unit_cost"], "purchases", False),
    BusinessToolSpec("calculate_purchase_total", "purchases", "Compute purchase draft subtotal and GST", [], [], "purchases", False),
    BusinessToolSpec("confirm_purchase", "purchases", "Save purchase invoice and update stock/payable", ["items"], ["supplier_id"], "purchases", True),
    BusinessToolSpec("get_purchase_history", "purchases", "List recent supplier purchases", [], ["supplier_name"], "purchases", False),

    # Customer Tools
    BusinessToolSpec("create_customer", "customers", "Create customer profile", ["name"], ["phone"], "customers", True),
    BusinessToolSpec("search_customer", "customers", "Find customer by name or phone", ["query"], [], "customers", False),
    BusinessToolSpec("get_customer_details", "customers", "Get customer profile and outstanding", ["customer_name"], [], "customers", False),
    BusinessToolSpec("get_customer_balance", "customers", "Get customer pending Khata balance", ["customer_name"], [], "customers", False),
    BusinessToolSpec("get_customer_history", "customers", "Get customer purchase & invoice history", ["customer_name"], [], "customers", False),
    BusinessToolSpec("get_customer_ledger", "customers", "Get customer ledger entries", ["customer_name"], [], "customers", False),
    BusinessToolSpec("prepare_customer_payment", "customers", "Prepare customer receipt confirmation", ["customer_id", "amount"], ["method"], "customers", True),
    BusinessToolSpec("confirm_customer_payment", "customers", "Execute confirmed customer payment receipt", ["token"], [], "customers", True),

    # Supplier Tools
    BusinessToolSpec("create_supplier", "suppliers", "Create supplier profile", ["name"], ["phone"], "suppliers", True),
    BusinessToolSpec("search_supplier", "suppliers", "Find supplier by name", ["query"], [], "suppliers", False),
    BusinessToolSpec("get_supplier_details", "suppliers", "Get supplier profile and pending payable", ["supplier_name"], [], "suppliers", False),
    BusinessToolSpec("get_supplier_balance", "suppliers", "Get pending payable to supplier", ["supplier_name"], [], "suppliers", False),
    BusinessToolSpec("get_supplier_ledger", "suppliers", "Get supplier purchase & payment ledger", ["supplier_name"], [], "suppliers", False),
    BusinessToolSpec("prepare_supplier_payment", "suppliers", "Prepare supplier payout confirmation", ["supplier_id", "amount"], ["method"], "suppliers", True),
    BusinessToolSpec("confirm_supplier_payment", "suppliers", "Execute confirmed supplier payout", ["token"], [], "suppliers", True),

    # Financial Tools
    BusinessToolSpec("prepare_expense", "expenses", "Prepare expense confirmation", ["category", "amount"], ["description", "method"], "expenses", True),
    BusinessToolSpec("confirm_expense", "expenses", "Execute confirmed expense record", ["token"], [], "expenses", True),
    BusinessToolSpec("prepare_income", "income", "Prepare non-invoice income record", ["title", "amount"], ["category"], "income", True),
    BusinessToolSpec("confirm_income", "income", "Execute confirmed income record", ["token"], [], "income", True),
    BusinessToolSpec("get_cash_balance", "cash_bank", "Get Cash in Hand balance", [], [], "cash_bank", False),
    BusinessToolSpec("get_bank_balance", "cash_bank", "Get Bank account balance", [], [], "cash_bank", False),
    BusinessToolSpec("get_receivables", "ledger", "Get total customer receivables", [], [], "ledger", False),
    BusinessToolSpec("get_payables", "ledger", "Get total supplier payables", [], [], "ledger", False),
    BusinessToolSpec("get_ledger", "ledger", "Get general ledger & trial balance status", [], [], "ledger", False),
    BusinessToolSpec("calculate_profit", "profit_loss", "Calculate profit & margin from cost and selling price", ["cost", "selling"], [], "calculator", False),
    BusinessToolSpec("get_profit_loss", "profit_loss", "Get business P&L statement (Revenue, COGS, Net Profit)", [], [], "profit_loss", False),
    BusinessToolSpec("prepare_day_closing", "cash_bank", "Prepare cash drawer day closing reconciliation", [], [], "cash_bank", True),

    # Tax Tools
    BusinessToolSpec("calculate_gst", "gst_tax", "Calculate exclusive/inclusive GST", ["amount", "rate"], [], "gst_tax", False),
    BusinessToolSpec("calculate_reverse_gst", "gst_tax", "Extract base & GST from inclusive amount", ["amount", "rate"], [], "gst_tax", False),
    BusinessToolSpec("get_gst_summary", "gst_tax", "Get collected output GST & ITC summary", [], [], "gst_tax", False),
    BusinessToolSpec("prepare_gst_report", "gst_tax", "Open GSTR-1 / GSTR-3B draft preparation view", [], ["return_type"], "gst_tax", False),
    BusinessToolSpec("get_tax_liability_estimate", "gst_tax", "Estimate net GST liability after ITC", [], [], "gst_tax", False),

    # Quotation Tools
    BusinessToolSpec("create_quotation", "quotations", "Create product/service quotation", ["items"], ["customer_id"], "quotations", True),
    BusinessToolSpec("update_quotation", "quotations", "Update quotation status or items", ["quotation_id"], ["status"], "quotations", True),
    BusinessToolSpec("preview_quotation", "quotations", "Preview quotation details", ["quotation_id"], [], "quotations", False),
    BusinessToolSpec("generate_quotation_pdf", "quotations", "Open printable quotation PDF view", [], ["quotation_id"], "quotations", False),
    BusinessToolSpec("convert_quotation_to_invoice", "quotations", "Convert accepted quotation to sales invoice", ["quotation_id"], ["payment_method"], "quotations", True),

    # Report Tools
    BusinessToolSpec("generate_report", "reports", "Generate business report by module", ["report_type"], ["from_date", "to_date"], "reports", False),
    BusinessToolSpec("filter_report", "reports", "Filter report by date range", ["from_date", "to_date"], [], "reports", False),
    BusinessToolSpec("compare_report", "reports", "Compare current vs prior period metrics", [], [], "reports", False),
    BusinessToolSpec("export_report", "reports", "Navigate to report export (CSV/Excel/PDF)", ["report_type"], ["format"], "reports", False),

    # Staff & Reminder Tools
    BusinessToolSpec("get_staff_details", "staff", "List staff directory & roles", [], [], "staff", False),
    BusinessToolSpec("get_staff_performance", "staff", "Get staff-wise bills and sales", [], [], "staff", False),
    BusinessToolSpec("prepare_staff_creation", "staff", "Open staff creation form", [], ["name", "role"], "staff", True),
    BusinessToolSpec("create_reminder", "reminders", "Create a business reminder", ["title"], ["due_date"], "reminders", True),
    BusinessToolSpec("update_reminder", "reminders", "Update reminder status", ["reminder_id", "status"], [], "reminders", True),
    BusinessToolSpec("complete_reminder", "reminders", "Mark a reminder done", ["reminder_id"], [], "reminders", False),

    # Application Tools
    BusinessToolSpec("navigate_to_module", "settings", "Open any enabled module view", ["section"], [], "read", False),
    BusinessToolSpec("open_form", "settings", "Open module creation modal/form", ["form_name"], [], "read", False),
    BusinessToolSpec("populate_form", "settings", "Pre-fill draft form fields via voice", ["fields"], [], "read", False),
    BusinessToolSpec("change_language", "settings", "Switch Tamil / Tanglish / English voice language", ["language"], [], "settings", False),
    BusinessToolSpec("change_voice_speed", "settings", "Adjust female voice speaking rate", ["rate"], [], "settings", False),
    BusinessToolSpec("repeat_response", "assistant", "Replay last spoken assistant response", [], [], "read", False),
    BusinessToolSpec("stop_speaking", "assistant", "Stop active voice playback", [], [], "read", False),
    BusinessToolSpec("cancel_operation", "assistant", "Cancel pending confirmation or slot-filling", [], [], "read", False),
    BusinessToolSpec("prepare_backup", "security", "Prepare JSON business backup export", [], [], "security", False),
    BusinessToolSpec("prepare_restore", "security", "Navigate to backup restore controls", [], [], "security", True),
]

TOOL_MAP: Dict[str, BusinessToolSpec] = {t.tool_id: t for t in BUSINESS_TOOL_REGISTRY}


def list_tools_as_dicts() -> List[Dict[str, Any]]:
    return [asdict(t) for t in BUSINESS_TOOL_REGISTRY]
