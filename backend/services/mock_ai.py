"""Rule-based mock AI. Deterministic, free, and honest: results are always labelled as demo mode."""

import re
from typing import Any

REGEN_KEYS: dict[str, list[str]] = {
    "hero": ["hero_heading", "tagline"],
    "about": ["about", "description"],
    "contact": ["contact_text", "cta_label"],
    "seo": ["seo_title", "seo_description"],
    "theme": ["primary_color", "accent_color"],
    "products": ["product_descriptions"],
}
ASSISTANT_PATHS = [
    "template", "theme.primary_color", "theme.accent_color", "content.hero_heading", "content.tagline",
    "content.about", "content.contact_text", "content.cta_label", "content.offer_text", "business.description",
    "seo.title", "seo.description",
]

CATEGORY_WORDS = {
    "electronics": ["electronic", "mobile", "laptop", "phone", "tv", "gadget", "charger", "earphone"],
    "bakery": ["bakery", "cake", "pastry", "pastries", "bread", "cookie", "biscuit", "sweet", "mithai"],
    "clothing": ["cloth", "kapde", "kapda", "saree", "sari", "kurta", "fashion", "boutique", "garment", "shirt", "jeans", "dress"],
    "grocery": ["grocery", "kirana", "atta", "rice", "chawal", "dal", "masala", "spice", "general store", "provision", "vegetable", "sabzi"],
    "stationery": ["stationery", "stationary", "pen", "notebook", "copy"],
    "hardware": ["hardware", "paint", "tools", "plumbing", "sanitary"],
    "gift": ["gift", "toys", "toy"],
    "medical": ["medical", "chemist", "pharmacy", "medicine"],
}
PALETTES = {
    "electronics": ("#F28C28", "#64B5D5"), "grocery": ("#1F6B4F", "#B86132"),
    "clothing": ("#713F3E", "#A8805B"), "bakery": ("#85452F", "#C17A3D"),
}
COLOR_WORDS = {
    "green": "#15803D", "hara": "#15803D", "blue": "#2563EB", "neela": "#2563EB", "red": "#DC2626", "laal": "#DC2626",
    "orange": "#EA580C", "purple": "#7C3AED", "pink": "#DB2777", "black": "#111827", "kaala": "#111827",
    "yellow": "#CA8A04", "brown": "#78350F", "teal": "#0F766E", "gold": "#B45309",
}
DAY_WORDS = {
    "monday": ["monday", "somvar", "somwar"], "tuesday": ["tuesday", "mangalvar", "mangalwar"],
    "wednesday": ["wednesday", "budhvar", "budhwar"], "thursday": ["thursday", "guruvar", "guruwar", "brihaspativar"],
    "friday": ["friday", "shukravar", "shukrawar"], "saturday": ["saturday", "shanivar", "shaniwar"],
    "sunday": ["sunday", "ravivar", "raviwar", "itvaar", "itwar"],
}
HINGLISH_MARKERS = {"hai", "mera", "meri", "dukaan", "dukan", "karta", "karti", "baje", "aur", "naam", "hum", "main", "haan", "nahi", "kya", "mein"}
YES = {"yes", "haan", "han", "ha", "same", "yahi", "wahi", "ji", "bilkul", "sahi"}
NO = {"no", "nahi", "nahin", "koi nahi", "none", "never", "kabhi nahi", "open all days", "sab din"}


def detect_language(text: str) -> str:
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    words = set(re.findall(r"[a-z]+", text.lower()))
    return "hinglish" if len(words & HINGLISH_MARKERS) >= 2 else "en"


def detect_category(text: str) -> str | None:
    t = text.lower()
    scores = {cat: sum(t.count(w) for w in words) for cat, words in CATEGORY_WORDS.items()}
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] > 0 else None


def _phone(text: str) -> str | None:
    m = re.search(r"(?:\+?91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})", text)
    return re.sub(r"\D", "", m.group(1)) if m else None


def _hour(num: str, mins: str | None, marker: str) -> str:
    h = int(num)
    marker = (marker or "").lower()
    if marker in ("pm", "raat", "shaam", "sham", "evening", "night", "dopahar") and h < 12:
        h += 12
    return f"{h % 24:02d}:{int(mins or 0):02d}"


def _hours(text: str) -> tuple[str | None, str | None]:
    t = text.lower()
    m = re.search(r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:se|to|-|–|till|until)\s*(?:raat|shaam|sham)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?", t)
    if m:
        o = _hour(m.group(1), m.group(2), m.group(3) or "am")
        c_marker = m.group(6) if m.group(6) in ("am", "pm") else "pm"
        c = _hour(m.group(4), m.group(5), c_marker)
        return o, c
    om = re.search(r"(?:(subah|morning)\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?\s*(?:baje\s*)?(?:khul|open)", t)
    cm = re.search(r"(?:(raat|shaam|sham|night|evening)\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?\s*(?:baje\s*)?(?:band|close)", t)
    o = _hour(om.group(2), om.group(3), om.group(4) if om.group(4) in ("am", "pm") else "am") if om else None
    c = None
    if cm:
        c = _hour(cm.group(2), cm.group(3), cm.group(1) or (cm.group(4) if cm.group(4) in ("am", "pm") else "pm"))
    return o, c


def _days(text: str) -> list[str]:
    t = text.lower()
    return [d for d, words in DAY_WORDS.items() if any(w in t for w in words)]


def _parse_products(segment: str) -> list[dict]:
    category = re.search(r"\bcategory\s*[:=-]?\s*([^,;\n]+)", segment, re.I)
    description = re.search(r"\bdescription\s*[:=-]?\s*([^;\n]+)", segment, re.I)
    items = re.split(r",|\band\b|\baur\b|&|\n|;", segment)
    out = []
    for raw in items:
        item = raw.strip(" .")
        if not item or re.match(r"^(category|description)\b", item, re.I):
            continue
        unit = None
        unit_match = re.search(r"\b(?:per\s+)?(kilograms?|kg|grams?|g|litres?|liters?|l|ml|pieces?|pcs|packs?|packets?|dozen)\b", item, re.I)
        if unit_match:
            unit = unit_match.group(1)
            item = (item[:unit_match.start()] + item[unit_match.end():]).strip(" -:@.")
        price = None
        pm = re.search(r"(?:₹|rs\.?|inr)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:rs\b|rupees?|rupaye|₹|/-)", item, re.I) \
            or re.search(r"\s(\d{2,}[\d,]*)\s*$", item)
        if pm:
            price = float((pm.group(1) or pm.group(2) if pm.re.groups == 2 else pm.group(1)).replace(",", ""))
            item = (item[: pm.start()] + item[pm.end():]).strip(" -:@.")
        item = re.sub(r"^(main|mai|hum|we|i|bhi|also|sirf|only)\s+", "", item, flags=re.I)
        item = re.sub(r"\s+(bhi|wagera|etc)$", "", item, flags=re.I).strip()
        if 1 < len(item) <= 60:
            out.append({"name": item[0].upper() + item[1:], "price": price, "unit": unit,
                        "category": category.group(1).strip(" .") if category else None,
                        "description": description.group(1).strip(" .") if description else None})
    return out[:20]


def _products(text: str, forced: bool) -> list[dict]:
    t = text.strip()
    m = re.search(r"([^.]*?)\s+(?:sell|bech)\w*\s+(?:kar\w*|hai|hain|hoon|hu)", t, re.I)  # Hinglish: "X sell karta hoon"
    if m:
        return _parse_products(m.group(1))
    m = re.search(r"\b(?:sell|sells|selling|we have|available|milte hain)\b[:\s]+([^.]+)", t, re.I)
    if m:
        return _parse_products(m.group(1))
    return _parse_products(t) if forced else []


def _name(text: str, forced: bool) -> str | None:
    pats = [
        r"(?:shop|dukaan|dukan|store|bakery|boutique)\s+ka\s+naam\s+(.+?)\s+hai",
        r"naam\s+(.+?)\s+hai",
        r"(?:name is|called|named)\s+([\w&'. ]+?)(?:[.,]|\s+and\s|\s+we\s|$)",
    ]
    for p in pats:
        m = re.search(p, text, re.I)
        if m:
            return m.group(1).strip(" .\"'")[:80]
    if forced and len(text) <= 60:
        return re.sub(r"^(it'?s|its|the name is|naam|mera|meri)\s+", "", text.strip(" .\"'"), flags=re.I)[:80]
    return None


QUESTIONS = {
    "en": {
        "name": "What is the name of your shop?",
        "category": "What kind of shop is it — grocery, electronics, clothing, bakery or something else?",
        "products": "Add all the items you want to list in the product form. First choose how many items; each row has a name, price, selling unit, category, photo, and description.",
        "phone": "Which phone number should customers call?",
        "address": "What is your shop's address — area and city?",
        "hours": "What time does your shop open and close?",
        "whatsapp": "Is your WhatsApp number the same as {phone}? Say yes, or tell me the WhatsApp number.",
        "holidays": "Is the shop closed on any day of the week? Say the day, or 'no'.",
        "done": "I have everything needed. Click 'Generate my website' when you're ready.",
    },
    "hinglish": {
        "name": "Aapki dukaan ka naam kya hai?",
        "category": "Aapki dukaan kis cheez ki hai — kirana, electronics, kapde, bakery ya kuch aur?",
        "products": "Product form mein jitne items list karne hain unki ginti chunein. Har row mein naam, daam, unit, category, photo aur description alag se bharein.",
        "phone": "Customers kis number par call karein?",
        "address": "Dukaan ka address kya hai — area aur city?",
        "hours": "Dukaan kitne baje khulti aur kitne baje band hoti hai?",
        "whatsapp": "Kya aapka WhatsApp number bhi {phone} hai? 'Haan' bolein ya WhatsApp number batayein.",
        "holidays": "Hafte mein kisi din dukaan band rehti hai? Din batayein ya 'nahi' bolein.",
        "done": "Sab jaankari mil gayi! Jab ready hon, 'Generate my website' dabayein.",
    },
}
QUESTIONS["hi"] = QUESTIONS["hinglish"]
ACK = {"en": "Got it.", "hinglish": "Theek hai, noted.", "hi": "Theek hai, noted."}


def question_for(field: str | None, lang: str, collected: dict) -> str:
    q = QUESTIONS.get(lang, QUESTIONS["en"])
    if field == "products" and collected.get("products"):
        incomplete = next((p for p in collected["products"] if not (p.get("price") and p.get("unit") and p.get("category") and p.get("description"))), None)
        if incomplete:
            missing = []
            if not incomplete.get("price"): missing.append("exact selling price")
            if not incomplete.get("unit"): missing.append("unit (such as litre, kg, or piece)")
            if not incomplete.get("category"): missing.append("category")
            if not incomplete.get("description"): missing.append("a short description using your own words")
            if lang == "en":
                return f"For {incomplete['name']}, please tell me the {', '.join(missing)}. After generation, upload its product photo in Products."
            return f"{incomplete['name']} ke liye {', '.join(missing)} batayein. Website banne ke baad Products mein iski photo upload karein."
    return q.get(field or "done", q["done"]).replace("{phone}", collected.get("phone") or "your phone number")


class MockProvider:
    name = "mock"

    async def interview_turn(self, collected: dict, missing: list[str], current_field: str | None,
                             history: list[dict], text: str) -> dict:
        t = text.strip()
        low = t.lower()
        ex: dict[str, Any] = {"language": detect_language(t) if not history or detect_language(t) != "en" else collected.get("language", "en")}
        if (n := _name(t, current_field == "name")):
            ex["name"] = n
        if (c := detect_category(t)):
            ex["category"] = c
        phone = _phone(t)
        if phone:
            if current_field == "whatsapp" or "whatsapp" in low:
                ex["whatsapp"] = phone
            if current_field != "whatsapp" or not collected.get("phone"):
                ex.setdefault("phone", phone)
        prods = _products(t, current_field == "products")
        if current_field == "products" and collected.get("products"):
            known = next((p for p in collected["products"] if not (p.get("price") and p.get("unit") and p.get("category") and p.get("description"))), None)
            if known:
                details: dict[str, Any] = {"name": known["name"]}
                price_match = re.search(r"(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:rs\b|rupees?|rupaye|₹)", t, re.I)
                if price_match:
                    details["price"] = float((price_match.group(1) or price_match.group(2)).replace(",", ""))
                unit_match = re.search(r"\b(kg|kilograms?|g|grams?|litres?|liters?|l|ml|pieces?|pcs|packs?|packets?|dozen)\b", t, re.I)
                if unit_match: details["unit"] = unit_match.group(1)
                desc_match = re.search(r"(?:description|described as|it is)\s*[:,-]?\s*(.+)$", t, re.I)
                if desc_match: details["description"] = desc_match.group(1).strip(" .")
                category_match = re.search(r"(?:category|in the)\s+([a-z][a-z -]{1,30})", t, re.I)
                if category_match: details["category"] = category_match.group(1).strip(" .")
                prods = [details]
        if prods:
            ex["products"] = prods
        o, c2 = _hours(t)
        if o:
            ex["hours_open"] = o
        if c2:
            ex["hours_close"] = c2
        m = re.search(r"(?:address|pata)\s*(?:is|hai|:)?\s*(.+?)(?:\.|$)", t, re.I)
        if m:
            ex["address"] = m.group(1).strip()
        elif current_field == "address" and len(t) > 3:
            ex["address"] = t.strip(" .")
        days = _days(t)
        if days and (current_field == "holidays" or re.search(r"band|closed|holiday|chutti|off", low)):
            ex["holidays"] = days
        words = set(re.findall(r"[a-z]+", low))
        if current_field == "holidays" and not days and (words & {"no", "nahi", "nahin", "none"} or "all days" in low):
            ex["no_holidays"] = True
        if current_field == "whatsapp" and not phone and words & YES:
            ex["whatsapp_same_as_phone"] = True
        if "whatsapp" in low and ("same" in low or "bhi" in words) and not phone:
            ex["whatsapp_same_as_phone"] = True
        return {"extracted": ex, "category_confident": "category" in ex, "reply": None}

    async def generate_content(self, info: dict, template: str) -> dict:
        name = info.get("name") or "Our Shop"
        city = info.get("city") or ""
        cat = (info.get("category") or "general").replace("_", " ")
        prods = [p["name"] for p in info.get("products", [])][:3]
        hin = info.get("language") in ("hi", "hinglish")
        listed = ", ".join(prods) if prods else cat + " products"
        p, a = PALETTES.get(template, ("#2563EB", "#EA580C"))
        return {
            "hero_heading": f"{name}" + (" — aapki apni dukaan" if hin else f" — your local {cat} store"),
            "tagline": (f"{listed} — sab kuch ek jagah." if hin else f"{listed} and more, close to home."),
            "description": (f"{name} ek local {cat} shop hai." if hin else f"{name} is a local {cat} shop."),
            "about": (f"{name} mein aapko {listed} milenge. Humse seedha call ya WhatsApp par baat karein."
                      if hin else f"At {name} you'll find {listed}. Call or message us on WhatsApp for availability."),
            "contact_text": "Call ya WhatsApp karein, hum jaldi jawab denge." if hin else "Call or WhatsApp us and we'll get back to you.",
            "cta_label": "WhatsApp karein" if hin else "Chat on WhatsApp",
            "seo_title": f"{name}{' in ' + city if city else ''} | {cat.title()} Shop"[:60],
            "seo_description": f"{name}: {listed}. Opening hours, contact and location."[:155],
            "primary_color": p, "accent_color": a,
            "product_descriptions": {},
        }

    async def regenerate(self, section: str, website: dict, products: list[dict]) -> dict:
        b, c = website["business"], website["content"]
        name, cat = b["name"], b["category"].replace("_", " ")
        if section == "hero":
            return {"hero_heading": f"Welcome to {name}", "tagline": f"Trusted {cat} essentials, just around the corner."}
        if section == "about":
            return {"about": f"{name} serves the neighbourhood with {cat} products. Visit us or reach out on WhatsApp to check what's in stock today.",
                    "description": f"Your neighbourhood {cat} shop."}
        if section == "contact":
            return {"contact_text": "Have a question? Message us on WhatsApp or give us a call.", "cta_label": "Message us"}
        if section == "seo":
            city = b.get("address", {}).get("city")
            return {"seo_title": f"{name}{' ' + city if city else ''} – {cat.title()}"[:60],
                    "seo_description": f"Visit {name} for {cat} products. See timings, products and contact details."[:155]}
        if section == "theme":
            order = list(PALETTES.values())
            cur = website["theme"]["primary_color"].upper()
            idx = next((i for i, p in enumerate(order) if p[0].upper() == cur), -1)
            p, a = order[(idx + 1) % len(order)]
            return {"primary_color": p, "accent_color": a}
        return {"product_descriptions": {p["name"]: f"Quality {p['name'].lower()} from {name}." for p in products}}

    async def assistant(self, command: str, website: dict) -> dict:
        low = command.lower()
        ch: dict[str, Any] = {}
        msgs = []
        for word, hex_ in COLOR_WORDS.items():
            if re.search(rf"\b{word}\b", low):
                ch["theme.primary_color"] = hex_
                msgs.append(f"set the main color to {word}")
                break
        for t in ("electronics", "grocery", "clothing", "bakery"):
            if f"{t} template" in low or f"template {t}" in low:
                ch["template"] = t
                msgs.append(f"switched to the {t} template")
        if "offer" in low or "discount" in low or "sale" in low:
            ch["sections.offers.visible"] = True
            if not website["content"].get("offer_text"):
                ch["content.offer_text"] = "Ask us on WhatsApp about today's offers."
            msgs.append("turned on the special offers section")
        if "contact" in low or "button" in low or "visible" in low:
            ch["content.cta_label"] = "WhatsApp us now"
            ch["sections.contact.visible"] = True
            msgs.append("made the contact call-to-action stronger")
        if "description" in low or "about" in low:
            b = website["business"]
            ch["business.description"] = f"{b['name']} — your trusted neighbourhood {b['category'].replace('_', ' ')} shop."
            msgs.append("rewrote the business description")
        if "attractive" in low or "better" in low or "hero" in low or "heading" in low:
            ch["content.hero_heading"] = f"Welcome to {website['business']['name']}"
            msgs.append("refreshed the hero heading")
        message = ("Demo mode: I " + ", ".join(msgs) + ".") if msgs else (
            "Demo mode understands simple commands like 'change theme to green', 'add a special offers section', "
            "'make the contact button more visible' or 'improve my business description'.")
        return {"changes": ch, "message": message}
