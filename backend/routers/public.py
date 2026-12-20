"""Public, unauthenticated endpoints. Only published sites, only safe fields."""

import os
from xml.sax.saxutils import escape

from fastapi import APIRouter, HTTPException, Query, Request, Response

from lib.db import db
from models.schemas import HealthOut
from routers.deps import aware
from services import website_service as ws
from services.ai_provider import ai_mode
from services.storage import is_configured as storage_configured

router = APIRouter(tags=["public"])


async def _public_products(website_id: str):
    products = await db.products.find({"website_id": website_id}, {"_id": 0, "owner_id": 0}).sort("display_order", 1).to_list(500)
    # Product.available was added after some products had already been saved. Match the
    # Product schema default for those legacy records; only an explicit false means sold out.
    for product in products:
        product.setdefault("available", True)
    return products


@router.get("/health", response_model=HealthOut)
async def health():
    return HealthOut(status="ok", ai_mode=ai_mode(), storage=storage_configured())


@router.get("/public/sites/{slug}")
async def public_site(slug: str):
    w = await db.websites.find_one({"slug": slug.lower(), "status": "published"}, {"_id": 0})
    if not w:
        raise HTTPException(404, "This shop website does not exist or is not published")
    products = await _public_products(w["id"])
    return {"website": ws.public_view(aware(w)), "products": products}


@router.get("/public/sites")
async def list_public_sites(offset: int = Query(0, ge=0), limit: int = Query(60, ge=1, le=100)):
    """Public directory of published storefronts. It contains no owner or contact secrets."""
    sites = await db.websites.find({"status": "published", "slug": {"$type": "string"}}, {"_id": 0, "id": 1, "slug": 1,
                                                               "template": 1, "business.name": 1,
                                                               "business.category": 1, "business.description": 1,
                                                               "updated_at": 1}).sort("updated_at", -1).skip(offset).limit(limit + 1).to_list(limit + 1)
    return {"stores": [{"id": site["id"], "slug": site["slug"], "template": site["template"],
                         "name": site.get("business", {}).get("name", "Shop"),
                         "category": site.get("business", {}).get("category", "general"),
                         "description": site.get("business", {}).get("description"),
                         "updated_at": site.get("updated_at")} for site in sites[:limit]],
            "has_more": len(sites) > limit, "offset": offset, "limit": limit}


@router.get("/public/site-carts/{website_id}")
async def public_site_for_saved_cart(website_id: str):
    """Resolve a saved per-store browser cart back to its published storefront."""
    w = await db.websites.find_one({"id": website_id, "status": "published"}, {"_id": 0})
    if not w:
        raise HTTPException(404, "Shop not found or not published")
    products = await _public_products(website_id)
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
