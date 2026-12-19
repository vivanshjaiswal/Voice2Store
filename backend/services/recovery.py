"""Single-use password recovery for shopkeepers. All lookups use users.email."""
import hashlib
import hmac
import logging
import os
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

from lib.db import db
from lib.security import hash_password

logger = logging.getLogger(__name__)
LIFETIME = timedelta(minutes=5)
COOLDOWN = timedelta(seconds=60)
ATTEMPTS = 5


def send_code(email: str, code: str) -> None:
    message = EmailMessage()
    message["From"] = os.environ["SMTP_FROM"]
    message["To"] = email
    message["Subject"] = "Reset your Voice2Store password"
    message.set_content(
        f"Your Voice2Store password reset code is {code}. It expires in 5 minutes.\n"
        "Never share this code. If you did not request it, ignore this email."
    )
    port = int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    host = os.environ["SMTP_HOST"]
    connection = (smtplib.SMTP_SSL(host, port, timeout=12, context=context)
                  if port == 465 else smtplib.SMTP(host, port, timeout=12))
    with connection as smtp:
        if port != 465:
            smtp.starttls(context=context)
        smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)


def code_digest(nonce: str, code: str) -> str:
    secret = os.environ["JWT_SECRET"].encode()
    return hmac.new(secret, f"voice2store:reset:{nonce}:{code}".encode(), "sha256").hexdigest()


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def issue(email: str) -> None:
    # Run after the generic HTTP response, including for unregistered addresses.
    now = datetime.now(timezone.utc)
    code = f"{secrets.randbelow(1000000):06d}"
    nonce = secrets.token_hex(16)
    # Newest first. Only the last five sends are needed for a sliding hour.
    result = await db.users.update_one(
        {"email": email, "reset_sends.0": {"$not": {"$gt": now - COOLDOWN}},
         "reset_sends.4": {"$not": {"$gt": now - timedelta(hours=1)}}},
        {"$set": {"recovery": {"nonce": nonce, "digest": code_digest(nonce, code),
                               "expires": now + LIFETIME, "remaining": ATTEMPTS}},
         "$push": {"reset_sends": {"$each": [now], "$position": 0, "$slice": 5}}},
    )
    if not result.matched_count:
        return
    try:
        await run_in_threadpool(send_code, email, code)
    except Exception as exc:
        logger.error("Recovery email delivery failed (%s)", type(exc).__name__)
        await db.users.update_one({"email": email, "recovery.nonce": nonce},
                                  {"$unset": {"recovery": ""}})


async def verify(email: str, code: str) -> str:
    invalid = HTTPException(400, "Invalid or expired code. Try again or request a new code.")
    # Reserve an attempt before comparing, including under concurrent requests.
    user = await db.users.find_one_and_update(
        {"email": email, "recovery.remaining": {"$gt": 0},
         "recovery.expires": {"$gt": datetime.now(timezone.utc)}},
        {"$inc": {"recovery.remaining": -1}}, projection={"recovery": 1},
    )
    if not user:
        raise invalid
    challenge = user["recovery"]
    nonce = challenge["nonce"]
    if not hmac.compare_digest(challenge["digest"], code_digest(nonce, code)):
        raise invalid
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    result = await db.users.update_one(
        {"email": email, "recovery.nonce": nonce, "recovery.expires": {"$gt": now}},
        {"$set": {"recovery": {"grant": token_digest(token), "expires": now + LIFETIME}}},
    )
    if not result.matched_count:
        raise invalid
    return token


async def reset(email: str, token: str, password: str) -> None:
    invalid = HTTPException(400, "Invalid or expired reset session. Request a new code.")
    query = {"email": email, "recovery.grant": token_digest(token),
             "recovery.expires": {"$gt": datetime.now(timezone.utc)}}
    if not await db.users.find_one(query, {"_id": 1}):
        raise invalid
    hashed = await run_in_threadpool(hash_password, password)
    query["recovery.expires"] = {"$gt": datetime.now(timezone.utc)}
    result = await db.users.update_one(
        query, {"$set": {"password_hash": hashed}, "$unset": {"recovery": ""},
                "$inc": {"session_version": 1}},
    )
    if not result.matched_count:
        raise invalid
