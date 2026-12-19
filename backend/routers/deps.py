"""Small shared helpers for routers."""

from datetime import timezone

from fastapi import HTTPException

from lib.db import db

DATE_KEYS = ("created_at", "updated_at", "published_at")


def aware(doc: dict) -> dict:
    """Motor returns naive UTC datetimes; tag them so JSON carries the offset."""
    for k in DATE_KEYS:
        if doc.get(k) is not None and doc[k].tzinfo is None:
            doc[k] = doc[k].replace(tzinfo=timezone.utc)
    return doc


async def owned_website(website_id: str, user: dict) -> dict:
    """Tenant guard: the filter itself includes owner_id, so another owner's site is simply 'not found'."""
    doc = await db.websites.find_one({"id": website_id, "owner_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Website not found")
    return aware(doc)
