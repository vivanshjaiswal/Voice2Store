"""Validation + sanitisation for anything that came from a user or an AI model, before it is saved."""

import html
import re
from typing import Any, Optional

TAG_RE = re.compile(r"<[^>]*>")
SCRIPT_RE = re.compile(r"(javascript:|on\w+\s*=|<\s*script)", re.I)
HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
RESERVED_SLUGS = {"admin", "api", "app", "dashboard", "login", "register", "builder", "editor", "s", "www", "static"}
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def clean_text(value: Any, max_len: int = 1200) -> Optional[str]:
    """Plain text only: strip tags and script-ish fragments, unescape entities, collapse whitespace."""
    if value is None:
        return None
    s = html.unescape(str(value))
    s = TAG_RE.sub("", s)
    s = SCRIPT_RE.sub("", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:max_len] or None


def normalize_phone(value: Any) -> Optional[str]:
    """Indian mobile: 10 digits starting 6-9, optional +91/91/0 prefix. Returns 10 digits or None."""
    if not value:
        return None
    digits = re.sub(r"\D", "", str(value))
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


def normalize_time(value: Any) -> Optional[str]:
    if not value:
        return None
    s = str(value).strip()
    if TIME_RE.match(s):
        return s
    m = re.match(r"^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$", s, re.I)
    if not m:
        return None
    h, mins, ampm = int(m.group(1)), int(m.group(2) or 0), (m.group(3) or "").lower()
    if ampm == "pm" and h < 12:
        h += 12
    if ampm == "am" and h == 12:
        h = 0
    return f"{h:02d}:{mins:02d}" if 0 <= h < 24 and 0 <= mins < 60 else None


def normalize_days(values: Any) -> list[str]:
    out: list[str] = []
    for v in values or []:
        s = str(v).strip().lower()
        for d in DAYS:
            if s.startswith(d[:3]) and d not in out:
                out.append(d)
    return out


def valid_color(value: Any, fallback: str) -> str:
    return value if isinstance(value, str) and HEX_RE.match(value) else fallback


def valid_image_url(value: Any) -> Optional[str]:
    if not value:
        return None
    s = str(value).strip()
    if s.startswith("/api/files/") or re.match(r"^https://[\w.-]+\.[a-z]{2,}(/\S*)?$", s, re.I):
        return s
    raise ValueError("Image URL must be an https:// link or an uploaded image")


def slug_problem(slug: str) -> Optional[str]:
    if not 3 <= len(slug) <= 50:
        return "Use 3 to 50 characters"
    if not SLUG_RE.match(slug):
        return "Use lowercase letters, numbers and single hyphens only"
    if slug in RESERVED_SLUGS:
        return "This address is reserved"
    return None


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:50] or "my-shop"


def phone_grounded(phone: Optional[str], user_text: str) -> bool:
    """Anti-hallucination: a phone number is kept only if its 10 digits appear in what the user said."""
    return bool(phone) and phone in re.sub(r"\D", "", user_text)


def price_grounded(price: Any, user_text: str) -> bool:
    """Anti-hallucination: a price is kept only if that number appears in what the user said."""
    if price is None:
        return False
    try:
        target = int(float(price))
    except (TypeError, ValueError):
        return False
    numbers = {int(n) for n in re.findall(r"\d+", user_text.replace(",", ""))}
    return target in numbers
