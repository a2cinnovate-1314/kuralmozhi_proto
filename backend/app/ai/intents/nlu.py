from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

from rapidfuzz import fuzz

NUMBER_WORDS: Dict[str, float] = {
    "one": 1, "oru": 1, "onnu": 1, "ondru": 1, "ஒன்று": 1, "ஒரு": 1,
    "two": 2, "rendu": 2, "irandu": 2, "இரண்டு": 2, "ரெண்டு": 2,
    "three": 3, "moonu": 3, "moondru": 3, "மூன்று": 3, "மூணு": 3,
    "four": 4, "naalu": 4, "naangu": 4, "நான்கு": 4, "நாலு": 4,
    "five": 5, "anju": 5, "ainthu": 5, "ஐந்து": 5, "அஞ்சு": 5,
    "six": 6, "aaru": 6, "ஆறு": 6,
    "seven": 7, "ezhu": 7, "ஏழு": 7,
    "eight": 8, "ettu": 8, "எட்டு": 8,
    "nine": 9, "onbadhu": 9, "ஒன்பது": 9,
    "ten": 10, "pathu": 10, "பத்து": 10,
    "half": 0.5, "arai": 0.5, "அரை": 0.5,
    "quarter": 0.25, "kaal": 0.25, "கால்": 0.25,
}

PHONETIC_FIXES: List[Tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(in a queue|in the queue|any queue|in ecu|innick|inikku|iniku|innaki|innaiku|innaikku)\b", re.I), "inniku"),
    (re.compile(r"\b(net to|netu|nedu|naitu|nattu)\b", re.I), "nethu"),
    (re.compile(r"\b(everlow|evallow|how low|eblo|evvalavu|evalo|avlo|evlavu|yellow)\b", re.I), "evlo"),
    (re.compile(r"\b(adigama|adiga ma|adi gama|aadhigama|athigama|adhikam|athikam)\b", re.I), "adhigama"),
    (re.compile(r"\b(pan new|panu|pano|panna|panunga|pannunga|pannungo)\b", re.I), "pannu"),
    (re.compile(r"\b(solo|so low|cellu|sollunga|sollungo)\b", re.I), "sollu"),
    (re.compile(r"\b(card to|cat to|katu|kaatu|kaattunga)\b", re.I), "kaattu"),
    (re.compile(r"\b(kita|keeta|guitar|kitna)\b", re.I), "kitta"),
    (re.compile(r"\b(rise|arishi|arici)\b", re.I), "rice"),
    (re.compile(r"\b(shugar|sakkarai|sarkkarai)\b", re.I), "sugar"),
    (re.compile(r"\b(rubai|roobai|roopa|rupa)\b", re.I), "rupees"),
    (re.compile(r"\b(kill|killo|kilos|kgs)\b", re.I), "kilo"),
    (re.compile(r"\b(liters|litres|ltr|ltrs)\b", re.I), "litre"),
    (re.compile(r"\b(in num|enum|in um)\b", re.I), "innum"),
    (re.compile(r"\b(conform|confirmed)\b", re.I), "confirm"),
    (re.compile(r"\b(persent|satavitham)\b", re.I), "percent"),
    (re.compile(r"\b(coral modi|coral mozhi|keralam|kural mori|koral|kural modi)\b", re.I), "kuralmozhi"),
    (re.compile(r"\b(podu|podunga|poda|pottu)\b", re.I), "create pannu"),
    (re.compile(r"\b(eludhu|ezhudhu|note pannu)\b", re.I), "add pannu"),
]


def normalize_spoken_text(raw: str) -> str:
    s = raw.strip().lower()
    for pat, repl in PHONETIC_FIXES:
        s = pat.sub(repl, s)

    # Strip leading wake phrase when followed by a command
    stripped_wake = re.sub(
        r"^(?:hey|hi|ok|okay)?\s*kural\s*mozhi[,:\s]+",
        "",
        s,
        flags=re.I,
    ).strip()
    if len(stripped_wake) >= 3:
        s = stripped_wake

    for word, val in NUMBER_WORDS.items():
        s = re.sub(rf"(^|\s){re.escape(word)}(?=\s|$)", rf"\g<1>{val:g}", s, flags=re.I)

    s = (
        s.replace("கிலோ", "kilo")
        .replace("லிட்டர்", "litre")
        .replace("ரூபாய்", "rupees")
        .replace("சதவீதம்", "percent")
        .replace("பில்", "bill")
        .replace("சேல்ஸ்", "sales")
        .replace("விற்பனை", "sales")
        .replace("ஸ்டாக்", "stock")
        .replace("இருப்பு", "stock")
        .replace("செலவு", "expense")
        .replace("லாபம்", "profit")
        .replace("வரவு", "income")
        .replace("பேலன்ஸ்", "pending")
        .replace("பாக்கி", "pending")
        .replace("இன்னைக்கு", "inniku")
        .replace("இன்று", "inniku")
        .replace("நேற்று", "nethu")
        .replace("நேத்து", "nethu")
        .replace("எவ்வளவு", "evlo")
        .replace("அதிகமா", "adhigama")
        .replace("அதிகம்", "adhigama")
        .replace("சேர்", "add pannu")
        .replace("சொல்லுங்க", "sollu")
        .replace("சொல்லு", "sollu")
        .replace("காட்டுங்க", "kaattu")
        .replace("காட்டு", "kaattu")
    )
    return re.sub(r"\s+", " ", s).strip()


def extract_numbers(text: str) -> List[float]:
    return [float(m) for m in re.findall(r"\d+(?:\.\d+)?", text)]


def detect_expense_category(text: str) -> Optional[str]:
    low = text.lower()
    mapping = [
        ("Fuel", r"\b(petrol|diesel|fuel|ev\s*charge)\b"),
        ("Rent", r"\b(rent|lease|vaadagai|shop\s*rent)\b"),
        ("Salary", r"\b(salary|wages|staff\s*pay|sambalam)\b"),
        ("Electricity", r"\b(electricity|eb\s*bill|tneb|power|current\s*bill)\b"),
        ("Transport", r"\b(transport|auto|courier|delivery|freight|lorry)\b"),
        ("Maintenance", r"\b(maintenance|repair|service\s*cost)\b"),
        ("Office", r"\b(office|stationery|internet|wifi|recharge)\b"),
        ("Packaging", r"\b(packaging|pack|box|cover|bag)\b"),
        ("Marketing", r"\b(marketing|ad|ads|poster|banner)\b"),
    ]
    for cat, pattern in mapping:
        if re.search(pattern, low, re.I):
            return cat
    return None


def detect_payment_method(text: str) -> Optional[str]:
    if re.search(r"\b(upi|gpay|phonepe|paytm)\b", text, re.I):
        return "upi"
    if re.search(r"\b(card|swipe|debit|credit card)\b", text, re.I):
        return "card"
    if re.search(r"\b(bank|neft|imps|transfer)\b", text, re.I):
        return "bank"
    if re.search(r"\b(credit|khata|udhar|kadan)\b", text, re.I):
        return "credit"
    if re.search(r"\b(cash|panam)\b", text, re.I):
        return "cash"
    return None


def match_customer_rapidfuzz(text: str, customers: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    lower = text.lower()
    best_cust = None
    best_score = 0.0
    for c in customers:
        name = c["name"].lower()
        first = name.split()[0]
        if name in lower or (len(first) >= 3 and re.search(rf"\b{re.escape(first)}\b", lower)):
            return c
        score = max(fuzz.partial_ratio(first, lower), fuzz.partial_ratio(name, lower))
        if score >= 82 and score > best_score:
            best_score = score
            best_cust = c
    return best_cust


def match_supplier_rapidfuzz(text: str, suppliers: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    lower = text.lower()
    best_sup = None
    best_score = 0.0
    for s in suppliers:
        name = s["name"].lower()
        first = name.split()[0]
        if name in lower or (len(first) >= 3 and re.search(rf"\b{re.escape(first)}\b", lower)):
            return s
        score = max(fuzz.partial_ratio(first, lower), fuzz.partial_ratio(name, lower))
        if score >= 82 and score > best_score:
            best_score = score
            best_sup = s
    return best_sup


def match_catalog_rapidfuzz(text: str, catalog: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    lower = text.lower()
    scored: List[Tuple[float, Dict[str, Any]]] = []
    for item in catalog:
        if not item.get("active", True):
            continue
        best = 0.0
        candidates = [item["name"].lower()] + [a.lower() for a in item.get("aliases", [])]
        for alias in candidates:
            if not alias:
                continue
            if re.search(rf"\b{re.escape(alias)}\b", lower):
                best = max(best, 100.0 + len(alias))
            else:
                score = fuzz.partial_ratio(alias, lower)
                if score >= 84:
                    best = max(best, float(score))
        if best > 0:
            scored.append((best, item))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [x[1] for x in scored]


def parse_multi_bill_items(text: str, catalog: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    segments = re.split(r"\b(?:and|matrum|plus)\b|,", text, flags=re.I)
    items: List[Dict[str, Any]] = []
    for seg in segments:
        matched = match_catalog_rapidfuzz(seg, catalog)
        if not matched:
            continue
        item = matched[0]
        nums = extract_numbers(seg)
        qty = 1.0
        custom_price = None
        if "rupees" in seg or "rs" in seg:
            pm = re.search(r"(\d+(?:\.\d+)?)\s*(?:rupees|rs)", seg, re.I)
            if pm and item["kind"] == "service":
                custom_price = float(pm.group(1))
            elif nums:
                qty = nums[0]
        elif nums:
            qty = nums[0]
        if qty <= 0:
            qty = 1.0
        items.append({"item": item, "quantity": qty, "customPrice": custom_price})
    return items
