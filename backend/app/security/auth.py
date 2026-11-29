from __future__ import annotations

import hashlib
import hmac
import time
from collections import defaultdict, deque
from typing import Dict, List, Optional

from fastapi import HTTPException

from app.core.config import settings

ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "Owner": ["all"],
    "Manager": ["dashboard", "sales_billing", "products_services", "purchases", "inventory", "customers", "suppliers", "payments", "income", "expenses", "quotations", "reports", "calculator", "reminders", "gst_tax", "profit_loss"],
    "Accountant": ["dashboard", "payments", "income", "expenses", "ledger", "cash_bank", "gst_tax", "profit_loss", "reports", "calculator"],
    "Cashier": ["dashboard", "sales_billing", "customers", "quotations", "calculator", "inventory_read"],
    "Staff": ["dashboard", "sales_billing", "quotations", "calculator"],
}


def has_permission(role: str, required_permission: str, custom_permissions: Optional[List[str]] = None) -> bool:
    perms = custom_permissions if custom_permissions else ROLE_PERMISSIONS.get(role, [])
    if "all" in perms:
        return True
    if required_permission == "read":
        return True
    return required_permission in perms


def issue_session_token(business_id: str, actor_name: str, role: str) -> str:
    payload = f"{business_id}|{actor_name}|{role}|{int(time.time())}"
    sig = hmac.new(settings.secret_key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    return f"{payload}|{sig}"


def verify_session_token(token: Optional[str]) -> Optional[Dict[str, str]]:
    if not token or token.count("|") != 4:
        return None
    parts = token.split("|")
    payload = "|".join(parts[:4])
    sig = parts[4]
    expected = hmac.new(settings.secret_key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    if not hmac.compare_digest(sig, expected):
        return None
    return {
        "business_id": parts[0],
        "actor_name": parts[1],
        "role": parts[2],
    }


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, deque[float]] = defaultdict(deque)

    def check(self, client_key: str) -> None:
        now = time.time()
        q = self._hits[client_key]
        while q and now - q[0] > self.window_seconds:
            q.popleft()
        if len(q) >= self.max_requests:
            raise HTTPException(status_code=429, detail="Rate limit exceeded. Please slow down.")
        q.append(now)


rate_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60)
