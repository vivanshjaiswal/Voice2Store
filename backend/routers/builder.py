"""AI business interview: voice/text messages -> extraction -> follow-up questions -> website generation."""

import uuid
from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException

from lib.db import db
from lib.security import current_user, rate_limit
from models.schemas import BuilderSession, MessageIn, Website
from routers.deps import aware
from services import validation as v
from services import website_service as ws
from services.ai_provider import ai_mode, run_ai
from services.mock_ai import ACK, question_for

router = APIRouter(prefix="/builder", tags=["builder"])

GREETING = ("Namaste! Tell me about your shop — its name, what you sell, your timings and phone number. "
            "You can speak or type in English, Hindi or Hinglish.")


def _out(s: dict) -> BuilderSession:
    for m in s["messages"]:
        if m["at"].tzinfo is None:
            m["at"] = m["at"].replace(tzinfo=timezone.utc)
    return BuilderSession(
        id=s["id"], status=s["status"], messages=s["messages"], collected=s["collected"],
        fields=ws.field_statuses(s["collected"], s["skipped"], s["answered"]),
        current_field=s.get("current_field"), website_id=s.get("website_id"),
        ai_mode=s["ai_mode"], ai_notice=s.get("ai_notice"),
    )


async def _owned_session(session_id: str, user: dict) -> dict:
    s = await db.generation_sessions.find_one({"id": session_id, "owner_id": user["id"]}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Builder session not found")
    return aware(s)


def _required_done(s: dict) -> bool:
    return all(ws.field_complete(k, s["collected"], s["answered"]) for k in ws.REQUIRED)


@router.post("/sessions", response_model=BuilderSession, status_code=201)
async def create_session(user: dict = Depends(current_user)):
    ts = ws.now()
    s = {"id": str(uuid.uuid4()), "owner_id": user["id"], "status": "interviewing",
         "messages": [{"role": "assistant", "content": GREETING, "source": None, "at": ts}],
         "collected": {"holidays": [], "products": [], "language": "en"}, "skipped": [], "answered": [],
         "current_field": None, "website_id": None, "transcript": "", "ai_mode": ai_mode(), "ai_notice": None,
         "created_at": ts, "updated_at": ts}
    await db.generation_sessions.insert_one(s.copy())
    return _out(s)


@router.get("/sessions/{session_id}", response_model=BuilderSession)
async def get_session(session_id: str, user: dict = Depends(current_user)):
    return _out(await _owned_session(session_id, user))


@router.post("/sessions/{session_id}/messages", response_model=BuilderSession,
             dependencies=[rate_limit("ai", 30, 60)])
async def send_message(session_id: str, body: MessageIn, user: dict = Depends(current_user)):
    s = await _owned_session(session_id, user)
    if s["status"] == "generated":
        raise HTTPException(409, "This website was already generated. Open it in the editor.")
    text = v.clean_text(body.text, 2000)
    if not text:
        raise HTTPException(422, "Please say or type something about your shop")
    missing_before = ws.missing_fields(s["collected"], s["skipped"], s["answered"])
    history = [{"role": m["role"], "content": m["content"]} for m in s["messages"]]
    result, mode, notice = await run_ai("interview_turn", s["collected"], missing_before, s.get("current_field"), history, text)

    all_user_text = (s.get("transcript", "") + "\n" + text).strip()
    extracted = result.get("extracted") if isinstance(result.get("extracted"), dict) else {}
    s["collected"] = ws.merge_extracted(s["collected"], extracted, all_user_text, s["answered"])
    missing = ws.missing_fields(s["collected"], s["skipped"], s["answered"])
    if not s["collected"].get("category") and "category" not in missing:
        missing.insert(0, "category")
    next_field = missing[0] if missing else None
    lang = s["collected"].get("language", "en")

    ai_reply = v.clean_text(result.get("reply"), 600) if mode == "live" else None
    if next_field is None:
        reply = question_for(None, lang, s["collected"])
    else:
        reply = ai_reply or f"{ACK.get(lang, 'Got it.')} {question_for(next_field, lang, s['collected'])}"

    ts = ws.now()
    s["messages"] += [{"role": "user", "content": text, "source": body.source, "at": ts},
                      {"role": "assistant", "content": reply, "source": None, "at": ts}]
    s.update(transcript=all_user_text, current_field=next_field, ai_mode=mode, ai_notice=notice,
             status="ready" if _required_done(s) else "interviewing", updated_at=ts)
    await db.generation_sessions.update_one({"id": s["id"], "owner_id": user["id"]}, {"$set": {
        k: s[k] for k in ("messages", "collected", "answered", "transcript", "current_field", "ai_mode", "ai_notice", "status", "updated_at")}})
    return _out(s)


@router.post("/sessions/{session_id}/skip", response_model=BuilderSession)
async def skip_field(session_id: str, user: dict = Depends(current_user)):
    s = await _owned_session(session_id, user)
    field = s.get("current_field")
    if not field:
        raise HTTPException(400, "There is no question to skip")
    if field in ws.REQUIRED:
        raise HTTPException(400, "This detail is required to build your website and cannot be skipped")
    s["skipped"].append(field)
    missing = ws.missing_fields(s["collected"], s["skipped"], s["answered"])
    next_field = missing[0] if missing else None
    lang = s["collected"].get("language", "en")
    s["messages"].append({"role": "assistant", "content": ("Skipped. " + question_for(next_field, lang, s["collected"])).strip(),
                          "source": None, "at": ws.now()})
    s.update(current_field=next_field, updated_at=ws.now())
    await db.generation_sessions.update_one({"id": s["id"], "owner_id": user["id"]}, {"$set": {
        k: s[k] for k in ("skipped", "messages", "current_field", "updated_at")}})
    return _out(s)


@router.post("/sessions/{session_id}/generate", response_model=Website, status_code=201,
             dependencies=[rate_limit("ai", 30, 60)])
async def generate(session_id: str, user: dict = Depends(current_user)):
    s = await _owned_session(session_id, user)
    if s["status"] == "generated" and s.get("website_id"):
        raise HTTPException(409, "Website already generated for this session")
    if not _required_done(s):
        missing = [k for k in ws.REQUIRED if not ws.field_complete(k, s["collected"], s["answered"])]
        raise HTTPException(400, f"Still missing required details: {', '.join(missing)}")
    c = s["collected"]
    template = ws.TEMPLATE_FOR.get(c.get("category") or "general", "grocery")
    content, mode, _ = await run_ai("generate_content", c, template)
    site = ws.build_website(user["id"], c, content, mode)
    await db.websites.insert_one(site.copy())
    descs = content.get("product_descriptions") if isinstance(content.get("product_descriptions"), dict) else {}
    products = [{
        "id": str(uuid.uuid4()), "website_id": site["id"], "owner_id": user["id"], "name": p["name"],
        "description": v.clean_text(descs.get(p["name"]), 400), "price": p.get("price"),
        "category": p.get("category"), "unit": None, "image_url": None, "available": True, "display_order": i,
    } for i, p in enumerate(c.get("products", []))]
    if products:
        await db.products.insert_many([p.copy() for p in products])
    await db.generation_sessions.update_one({"id": s["id"], "owner_id": user["id"]},
                                            {"$set": {"status": "generated", "website_id": site["id"], "updated_at": ws.now()}})
    return Website(**site)
