"""Single-use customer password reset links. Only token digests are stored."""
import hashlib
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from starlette.concurrency import run_in_threadpool

from lib.db import db
from lib.security import hash_password
from services.email_delivery import send as deliver_email

logger = logging.getLogger(__name__)
LIFETIME = timedelta(minutes=30)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _send_link(email: str, token: str, store_slug: str) -> None:
    if not os.getenv("PUBLIC_APP_URL"):
        raise RuntimeError("Email delivery is not configured")
    link = f"{os.environ['PUBLIC_APP_URL'].rstrip('/')}/s/{store_slug}/customer/reset-password?token={token}"
    message = EmailMessage()
    message["To"] = email
    message["Subject"] = "Reset your password"
    message.set_content(f"Use this link to reset your password for {store_slug}. It expires in 30 minutes and works once.\n\n{link}\n\nIf you did not request this, ignore this email.")
    deliver_email(message)


async def issue(email: str, store_id: str, store_slug: str) -> None:
    customer = await db.customers.find_one({"store_id": store_id, "email": email}, {"_id": 0, "id": 1})
    if not customer:
        return
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    result = await db.customers.update_one(
        {"id": customer["id"], "store_id": store_id,
         "$or": [{"reset_sent_at": {"$exists": False}},
                                        {"reset_sent_at": {"$lt": now - timedelta(seconds=60)}}]},
        {"$set": {"password_reset": {"digest": _digest(token), "expires_at": now + LIFETIME},
                  "reset_sent_at": now}},
    )
    if not result.matched_count:
        return
    try:
        await run_in_threadpool(_send_link, email, token, store_slug)
    except Exception as exc:
        logger.error("Customer password reset email failed (%s)", type(exc).__name__)
        await db.customers.update_one({"id": customer["id"], "store_id": store_id,
                                       "password_reset.digest": _digest(token)},
                                      {"$unset": {"password_reset": ""}})


async def reset(token: str, store_id: str, password: str) -> None:
    now = datetime.now(timezone.utc)
    query = {"store_id": store_id, "password_reset.digest": _digest(token),
             "password_reset.expires_at": {"$gt": now}}
    customer = await db.customers.find_one(query, {"_id": 0, "id": 1})
    if not customer:
        from fastapi import HTTPException
        raise HTTPException(400, "This reset link is invalid or expired. Request a new one.")
    hashed = await run_in_threadpool(hash_password, password)
    result = await db.customers.update_one(
        {**query, "id": customer["id"]},
        {"$set": {"password_hash": hashed, "store_scope_needs_registration": False},
         "$unset": {"password_reset": ""}, "$inc": {"session_version": 1}},
    )
    if not result.modified_count:
        from fastapi import HTTPException
        raise HTTPException(400, "This reset link is invalid or expired. Request a new one.")
