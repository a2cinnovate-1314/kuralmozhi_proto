# KURALMOZHI — Database Architecture

## Authoritative Data Model

KURALMOZHI uses a single authoritative relational database managed via **SQLAlchemy 2.x** and **Alembic** migrations:

- **Development / Demo**: SQLite (`sqlite:///./kuralmozhi_demo.db`)
- **Production**: PostgreSQL (`postgresql+psycopg://...` via `DATABASE_URL`)
- **Offline Browser Fallback**: Dexie.js IndexedDB (`DemoRepository`) only when the FastAPI backend is unreachable.

Every operational table carries an indexed `business_id` foreign key referencing `businesses.id` (`ON DELETE CASCADE`) to enforce strict multi-tenant business isolation.

## Normalized Tables (`backend/app/models/business_models.py`)

- `businesses`: Business profile, business type, GSTIN, enabled modules JSON, voice settings JSON, security settings JSON.
- `catalog_items`: Physical products and non-stock services, aliases, HSN/SAC, cost, selling price, GST rate, stock, batch/expiry.
- `customers` & `suppliers`: Party contact info, GSTIN, opening balance, live outstanding receivables/payables.
- `sales_invoices`, `quotations`, `purchases`: Header totals, tax splits (`cgst_total`, `sgst_total`, `igst_total`), line-item snapshots, payment status.
- `stock_movements`: Immutable stock ledger (`sale`, `sale_return`, `purchase`, `stock_in`, `stock_out`, `damaged`, `adjustment`).
- `payments`, `incomes`, `expenses`: Financial cashflow records preventing double counting of invoice revenue.
- `journal_entries`, `cash_bank_accounts`, `cash_bank_transactions`: Double-entry accounting lines and day open/close cashbook reconciliation.
- `staff_members`, `reminders`, `audit_logs`: RBAC roles, alerts, and UI/voice/system audit trail.
- `pending_confirmations`: Server-bound confirmation tokens (`token`, `tool_id`, `params_json`, `status`, `expires_at_epoch`) preventing stale or duplicate execution.

## Migrations

```bash
cd backend
.\.venv\Scripts\alembic.exe upgrade head
```
