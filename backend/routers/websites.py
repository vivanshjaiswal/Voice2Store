"""Owner-only website management: list, edit, delete, regenerate, assistant, completeness, publish."""

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.db import db
from lib.security import current_user, rate_limit
from models.schemas import (AssistantIn, Completeness, PublishIn, RegenerateIn, SlugCheck, Suggestion, Website,
                            WebsiteSummary, WebsiteUpdate)
from routers.deps import aware, owned_website
from services import validation as v
from services import website_service as ws
from services.ai_provider import run_ai
from services.mock_ai import REGEN_KEYS

router = APIRouter(tags=["websites"])


@router.get("/websites", response_model=list[WebsiteSummary])
async def list_websites(user: dict = Depends(current_user)):
    docs = await db.websites.find({"owner_id": user["id"]}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    out = []
    for d in docs:
        count = await db.products.count_documents({"website_id": d["id"], "owner_id": user["id"]})
        aware(d)
        out.append(WebsiteSummary(id=d["id"], name=d["business"]["name"], category=d["business"]["category"],
                                  template=d["template"], status=d["status"], slug=d.get("slug"),
                                  product_count=count, updated_at=d["updated_at"]))
    return out


@router.get("/websites/{website_id}", response_model=Website)
async def get_website(website_id: str, user: dict = Depends(current_user)):
    return Website(**await owned_website(website_id, user))


def _clean_update(body: WebsiteUpdate) -> dict:
    upd = body.model_dump(exclude_none=True)
    if "business" in upd:
        b = upd["business"]
        for key in ("phone", "whatsapp"):
            if b.get(key):
                ph = v.normalize_phone(b[key])
                if not ph:
                    raise HTTPException(422, f"Enter a valid 10-digit Indian mobile number for {key}")
                b[key] = ph
        b["name"] = v.clean_text(b["name"], 100) or "My Shop"
        b["description"] = v.clean_text(b.get("description"), 600)
        addr = b.get("address") or {}
        for k in ("line", "city", "state"):
            addr[k] = v.clean_text(addr.get(k), 200)
        if addr.get("pincode") and not str(addr["pincode"]).isdigit():
            raise HTTPException(422, "Pincode must be 6 digits")
        b["address"] = addr
    if "hours" in upd:
        h = upd["hours"]
        for k in ("open", "close"):
            if h.get(k) and not v.normalize_time(h[k]):
                raise HTTPException(422, "Opening hours must be in HH:MM format")
            h[k] = v.normalize_time(h.get(k))
        h["holidays"] = v.normalize_days(h.get("holidays"))
    if "content" in upd:
        upd["content"] = {k: (v.clean_text(val, 1200) or "") for k, val in upd["content"].items()}
    if "seo" in upd:
        upd["seo"] = {"title": (v.clean_text(upd["seo"]["title"], 70) or ""), "description": (v.clean_text(upd["seo"]["description"], 170) or "")}
    if "theme" in upd:
        for k in ("primary_color", "accent_color"):
            if not v.HEX_RE.match(upd["theme"][k]):
                raise HTTPException(422, "Colors must be 6-digit hex values like #2563EB")
    if "sections" in upd:
        seen = [s["type"] for s in upd["sections"]]
        if len(seen) != len(set(seen)):
            raise HTTPException(422, "Each section can appear only once")
    return upd


@router.patch("/websites/{website_id}", response_model=Website)
async def update_website(website_id: str, body: WebsiteUpdate, user: dict = Depends(current_user)):
    await owned_website(website_id, user)
    upd = _clean_update(body)
    upd["updated_at"] = ws.now()
    await db.websites.update_one({"id": website_id, "owner_id": user["id"]}, {"$set": upd})
    return Website(**await owned_website(website_id, user))


@router.delete("/websites/{website_id}", status_code=204)
async def delete_website(website_id: str, user: dict = Depends(current_user)):
    await owned_website(website_id, user)
    await db.products.delete_many({"website_id": website_id, "owner_id": user["id"]})
    await db.websites.delete_one({"id": website_id, "owner_id": user["id"]})


@router.post("/websites/{website_id}/regenerate", response_model=Suggestion, dependencies=[rate_limit("ai", 30, 60)])
async def regenerate(website_id: str, body: RegenerateIn, user: dict = Depends(current_user)):
    w = await owned_website(website_id, user)
    products = await db.products.find({"website_id": website_id, "owner_id": user["id"]}, {"_id": 0}).to_list(500)
    if body.section == "products":
        raise HTTPException(422, "Product descriptions must come from you. Edit each description in Products using your own wording.")
    result, mode, _ = await run_ai("regenerate", body.section, w, products)
    changes = ws.regen_to_changes(result, REGEN_KEYS[body.section])
    msg = f"New {body.section} suggestion applied to your draft. Review it, then Save." if changes else "No usable suggestion this time. Try again."
    return Suggestion(changes=changes, message=msg, ai_mode=mode)


@router.post("/websites/{website_id}/assistant", response_model=Suggestion, dependencies=[rate_limit("ai", 30, 60)])
async def assistant(website_id: str, body: AssistantIn, user: dict = Depends(current_user)):
    w = await owned_website(website_id, user)
    result, mode, _ = await run_ai("assistant", v.clean_text(body.command, 300), w)
    changes = ws.sanitize_changes(result.get("changes"), w)
    message = v.clean_text(result.get("message"), 300) or ("Done." if changes else "I couldn't change anything for that request.")
    return Suggestion(changes=changes, message=message, ai_mode=mode)


@router.get("/websites/{website_id}/completeness", response_model=Completeness)
async def get_completeness(website_id: str, user: dict = Depends(current_user)):
    w = await owned_website(website_id, user)
    count = await db.products.count_documents({"website_id": website_id, "owner_id": user["id"]})
    return Completeness(**ws.completeness(w, count))


@router.get("/slugs/check", response_model=SlugCheck)
async def check_slug(slug: str = Query(..., max_length=60), website_id: str | None = None,
                     user: dict = Depends(current_user)):
    slug = slug.strip().lower()
    problem = v.slug_problem(slug)
    if problem:
        return SlugCheck(slug=slug, available=False, reason=problem)
    taken = await db.websites.find_one({"slug": slug, "id": {"$ne": website_id}}, {"_id": 0, "id": 1})
    return SlugCheck(slug=slug, available=not taken, reason="This address is already taken" if taken else None)


@router.post("/websites/{website_id}/publish", response_model=Website)
async def publish(website_id: str, body: PublishIn, user: dict = Depends(current_user)):
    website = await owned_website(website_id, user)
    products = await db.products.find({"website_id": website_id, "owner_id": user["id"]}, {"_id": 0}).to_list(500)
    missing = []
    for product in products:
        fields = []
        if not str(product.get("name") or "").strip(): fields.append("name")
        if not str(product.get("image_url") or "").strip(): fields.append("image")
        if product.get("price") is None or product.get("price", 0) <= 0: fields.append("price")
        if not str(product.get("unit") or "").strip(): fields.append("unit")
        if not str(product.get("category") or "").strip(): fields.append("category")
        if not str(product.get("description") or "").strip(): fields.append("description")
        if fields:
            missing.append(f"{product.get('name') or 'Unnamed product'}: {', '.join(fields)}")
    if missing:
        raise HTTPException(422, "Complete product details before publishing: " + "; ".join(missing[:10]))
    slug = body.slug.strip().lower()
    problem = v.slug_problem(slug)
    if problem:
        raise HTTPException(422, problem)
    if await db.websites.find_one({"slug": slug, "id": {"$ne": website_id}}, {"_id": 0, "id": 1}):
        raise HTTPException(409, "This address is already taken. Try another one")
    ts = ws.now()
    await db.websites.update_one({"id": website_id, "owner_id": user["id"]},
                                 {"$set": {"slug": slug, "status": "published", "published_at": ts, "updated_at": ts}})
    return Website(**await owned_website(website_id, user))


@router.post("/websites/{website_id}/unpublish", response_model=Website)
async def unpublish(website_id: str, user: dict = Depends(current_user)):
    await owned_website(website_id, user)
    await db.websites.update_one({"id": website_id, "owner_id": user["id"]},
                                 {"$set": {"status": "draft", "updated_at": ws.now()}})
    return Website(**await owned_website(website_id, user))
