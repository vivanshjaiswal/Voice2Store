"""Public, unauthenticated endpoints. Only published sites, only safe fields."""

import os
from xml.sax.saxutils import escape

from fastapi import APIRouter, HTTPException, Request, Response

from lib.db import db
from models.schemas import HealthOut
from routers.deps import aware
from services import website_service as ws
from services.ai_provider import ai_mode
from services.storage import is_configured as storage_configured

router = APIRouter(tags=["public"])


@router.get("/health", response_model=HealthOut)
async def health():
    return HealthOut(status="ok", ai_mode=ai_mode(), storage=storage_configured())


@router.get("/public/sites/{slug}")
async def public_site(slug: str):
    w = await db.websites.find_one({"slug": slug.lower(), "status": "published"}, {"_id": 0})
    if not w:
        raise HTTPException(404, "This shop website does not exist or is not published")
    products = await db.products.find({"website_id": w["id"]}, {"_id": 0, "owner_id": 0}).sort("display_order", 1).to_list(500)
    return {"website": ws.public_view(aware(w)), "products": products}


@router.get("/public/sitemap.xml")
async def sitemap(request: Request):
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "localhost")
    base = f"{proto}://{host}"
    sites = await db.websites.find({"status": "published"}, {"_id": 0, "slug": 1, "updated_at": 1}).to_list(5000)
    urls = [f"<url><loc>{escape(base)}/</loc></url>"] + [
        f"<url><loc>{escape(base)}/s/{escape(s['slug'])}</loc><lastmod>{s['updated_at'].date().isoformat()}</lastmod></url>"
        for s in sites]
    xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(urls) + "</urlset>"
    return Response(content=xml, media_type="application/xml")
