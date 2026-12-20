"""Business rules for the AI interview and for turning collected info into a website."""

import uuid
from datetime import datetime, timezone
from typing import Any

from services import validation as v
from services.mock_ai import ASSISTANT_PATHS, PALETTES

# key, label, required, why it matters
FIELDS: list[tuple[str, str, bool, str]] = [
    ("name", "Shop name", True, "Shown in the header and in search results"),
    ("category", "Business type", True, "Picks the storefront design that fits your shop"),
    ("products", "Main products", True, "Customers see what you sell before visiting"),
    ("phone", "Phone number", True, "Customers can call you with one tap"),
    ("address", "Shop address", False, "Helps nearby customers find your shop"),
    ("hours", "Opening hours", False, "Customers know when you are open"),
    ("whatsapp", "WhatsApp number", False, "Turns on the WhatsApp chat button"),
    ("holidays", "Weekly closing day", False, "Saves customers a wasted trip"),
]
REQUIRED = [f[0] for f in FIELDS if f[2]]

TEMPLATE_FOR = {
    "electronics": "electronics", "mobile_accessories": "electronics",
    "grocery": "grocery", "hardware": "grocery", "stationery": "grocery", "medical": "grocery", "general": "grocery",
    "clothing": "clothing", "gift": "clothing",
    "bakery": "bakery",
}


def field_complete(key: str, c: dict, answered: list[str]) -> bool:
    if key == "products":
        products = c.get("products") or []
        return bool(products) and all(
            bool(str(p.get("name") or "").strip()) and isinstance(p.get("price"), (int, float)) and p.get("price", 0) > 0
            and bool(str(p.get("unit") or "").strip()) and bool(str(p.get("category") or "").strip())
            and bool(str(p.get("description") or "").strip()) for p in products
        )
    if key == "hours":
        return bool(c.get("hours_open") and c.get("hours_close"))
    if key == "holidays":
        return bool(c.get("holidays")) or "holidays" in answered
    if key == "whatsapp":
        return bool(c.get("whatsapp")) or "whatsapp" in answered
    return bool(c.get(key))


def field_statuses(c: dict, skipped: list[str], answered: list[str]) -> list[dict]:
    return [
        {"key": k, "label": label, "required": req, "complete": field_complete(k, c, answered),
         "skipped": k in skipped, "why": why}
        for k, label, req, why in FIELDS
    ]


def missing_fields(c: dict, skipped: list[str], answered: list[str]) -> list[str]:
    return [k for k, *_ in FIELDS if not field_complete(k, c, answered) and k not in skipped]


def merge_extracted(c: dict, ex: dict, user_text: str, answered: list[str]) -> dict:
    """Validate AI output and merge it into collected info. Phones/prices must be grounded in user text."""
    out = dict(c)
    for key in ("name", "description", "address", "city", "theme_preference"):
        val = v.clean_text(ex.get(key), 200 if key != "description" else 600)
        if val:
            out[key] = val
    if ex.get("category"):
        cat = str(ex["category"]).strip().lower().replace(" ", "_")
        if cat in TEMPLATE_FOR:
            out["category"] = cat
    if ex.get("email"):
        email = v.clean_text(ex["email"], 120)
        if email and "@" in email:
            out["email"] = email
    for key in ("phone", "whatsapp"):
        ph = v.normalize_phone(ex.get(key))
        if ph and v.phone_grounded(ph, user_text):
            out[key] = ph
    if ex.get("whatsapp_same_as_phone") is True and out.get("phone"):
        out["whatsapp"] = out["phone"]
    if ex.get("whatsapp_same_as_phone") is False and "whatsapp" not in answered and not out.get("whatsapp"):
        answered.append("whatsapp")
    for key in ("hours_open", "hours_close"):
        t = v.normalize_time(ex.get(key))
        if t:
            out[key] = t
    days = v.normalize_days(ex.get("holidays"))
    if days:
        out["holidays"] = days
    if ex.get("no_holidays") is True and "holidays" not in answered:
        answered.append("holidays")
    if ex.get("language") in ("en", "hi", "hinglish"):
        out["language"] = ex["language"]
    if isinstance(ex.get("products"), list):
        existing = {p["name"].lower(): p for p in out.get("products", [])}
        for p in ex["products"][:30]:
            if not isinstance(p, dict):
                continue
            name = v.clean_text(p.get("name"), 100)
            if not name:
                continue
            price = p.get("price")
            price = float(price) if isinstance(price, (int, float)) and price >= 0 and v.price_grounded(price, user_text) else None
            prev = existing.get(name.lower())
            raw_unit = v.clean_text(p.get("unit"), 30)
            raw_category = v.clean_text(p.get("category"), 50)
            raw_description = v.clean_text(p.get("description"), 400)
            grounded = user_text.casefold()
            existing[name.lower()] = {
                "name": name,
                "price": price if price is not None else (prev or {}).get("price"),
                "unit": raw_unit if raw_unit and raw_unit.casefold() in grounded else (prev or {}).get("unit"),
                "category": raw_category if raw_category and raw_category.casefold() in grounded else (prev or {}).get("category"),
                "description": raw_description if raw_description and raw_description.casefold() in grounded else (prev or {}).get("description"),
                "image_url": (prev or {}).get("image_url"),
            }
        out["products"] = list(existing.values())
    return out


def now() -> datetime:
    return datetime.now(timezone.utc)


def default_sections() -> list[dict]:
    return [{"type": t, "visible": t != "offers"} for t in ("hero", "about", "offers", "products", "hours", "location", "contact")]


def build_website(owner_id: str, c: dict, content: dict, ai_mode: str) -> dict:
    template = TEMPLATE_FOR.get(c.get("category") or "general", "grocery")
    pal = PALETTES[template]
    ts = now()
    lang = c.get("language", "en")
    return {
        "id": str(uuid.uuid4()),
        "owner_id": owner_id,
        "schema_version": 1,
        "slug": None,
        "status": "draft",
        "template": template,
        "business": {
            "name": c["name"][:100],
            "category": c.get("category") or "general",
            "description": v.clean_text(content.get("description") or c.get("description"), 600),
            "phone": c.get("phone"),
            "whatsapp": c.get("whatsapp"),
            "email": c.get("email"),
            "address": {"line": c.get("address"), "city": c.get("city"), "state": None, "pincode": None},
            "language": lang,
            "store_open": True,
        },
        "hours": {"open": c.get("hours_open"), "close": c.get("hours_close"), "holidays": c.get("holidays", [])},
        "content": {
            "hero_heading": v.clean_text(content.get("hero_heading"), 120) or c["name"],
            "tagline": v.clean_text(content.get("tagline"), 200) or "",
            "about": v.clean_text(content.get("about"), 1200) or "",
            "contact_text": v.clean_text(content.get("contact_text"), 300) or "",
            "cta_label": v.clean_text(content.get("cta_label"), 40) or "Chat on WhatsApp",
            "offer_text": "",
        },
        "theme": {"primary_color": v.valid_color(content.get("primary_color"), pal[0]),
                  "accent_color": v.valid_color(content.get("accent_color"), pal[1])},
        "sections": default_sections(),
        "seo": {"title": (v.clean_text(content.get("seo_title"), 70) or c["name"])[:70],
                "description": (v.clean_text(content.get("seo_description"), 170) or "")[:170]},
        "ai_mode": ai_mode,
        "created_at": ts,
        "updated_at": ts,
        "published_at": None,
    }


REGEN_TARGETS = {
    "hero_heading": ("content.hero_heading", 120), "tagline": ("content.tagline", 200),
    "about": ("content.about", 1200), "description": ("business.description", 600),
    "contact_text": ("content.contact_text", 300), "cta_label": ("content.cta_label", 40),
    "seo_title": ("seo.title", 70), "seo_description": ("seo.description", 170),
    "primary_color": ("theme.primary_color", 0), "accent_color": ("theme.accent_color", 0),
}


def regen_to_changes(result: dict, keys: list[str]) -> dict[str, Any]:
    changes: dict[str, Any] = {}
    for k in keys:
        if k not in REGEN_TARGETS or k not in result:
            continue
        path, limit = REGEN_TARGETS[k]
        if path.startswith("theme."):
            if v.HEX_RE.match(str(result[k])):
                changes[path] = result[k]
        else:
            val = v.clean_text(result[k], limit)
            if val:
                changes[path] = val
    return changes


def sanitize_changes(raw: Any, website: dict) -> dict[str, Any]:
    """Whitelist-only: the assistant may touch config paths, never arbitrary fields or code."""
    if not isinstance(raw, dict):
        return {}
    out: dict[str, Any] = {}
    for path, val in raw.items():
        if path.startswith("sections.") and path.endswith(".visible"):
            stype = path.split(".")[1]
            if stype in {s["type"] for s in website["sections"]} and isinstance(val, bool):
                out[path] = val
        elif path in ASSISTANT_PATHS:
            if path == "template":
                if val in ("electronics", "grocery", "clothing", "bakery"):
                    out[path] = val
            elif path.startswith("theme."):
                if isinstance(val, str) and v.HEX_RE.match(val):
                    out[path] = val
            else:
                limit = {"content.cta_label": 40, "content.hero_heading": 120, "seo.title": 70, "seo.description": 170}.get(path, 600)
                cleaned = v.clean_text(val, limit)
                if cleaned:
                    out[path] = cleaned
    return out


def completeness(w: dict, product_count: int) -> dict:
    b, h, c = w["business"], w["hours"], w["content"]
    items = [
        ("name", "Business name", bool(b.get("name")), "Add your shop name in Basic info."),
        ("description", "Business description", bool(b.get("description")), "Write one line about your shop, or use 'Regenerate'."),
        ("phone", "Contact number", bool(b.get("phone")), "Add a 10-digit phone number so customers can call."),
        ("whatsapp", "WhatsApp number", bool(b.get("whatsapp")), "Add a WhatsApp number to enable the chat button."),
        ("address", "Shop address", bool((b.get("address") or {}).get("line")), "Add your address so people can find you."),
        ("hours", "Opening hours", bool(h.get("open") and h.get("close")), "Set opening and closing time."),
        ("products", "Products (3 or more)", product_count >= 3, "Add at least 3 products with names."),
        ("about", "About section", bool(c.get("about")), "Fill the About text so visitors know your story."),
        ("seo", "SEO title & description", bool(w["seo"].get("title") and w["seo"].get("description")), "Generate or write a search title and description."),
    ]
    done = sum(1 for _, _, ok, _ in items if ok)
    return {"score": round(done * 100 / len(items)),
            "items": [{"key": k, "label": lab, "complete": ok, "tip": tip} for k, lab, ok, tip in items]}


def public_view(w: dict) -> dict:
    """Only what a visitor may see. No owner id, no email unless the owner added it to the site, no AI internals."""
    return {k: w[k] for k in ("id", "slug", "template", "business", "hours", "content", "theme", "sections", "seo", "updated_at")}
