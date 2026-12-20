"""Password hashing (bcrypt), JWT issue/verify, the current-user dependency and a small rate limiter."""

import hashlib
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Query, Request

from lib.db import db

JWT_ALGO = "HS256"
JWT_TTL_DAYS = 7
COOKIE_NAME = "v2s_token"
CUSTOMER_COOKIE_PREFIX = "v2s_customer_"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_token(user_id: str, version: int = 0) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": user_id, "version": version, "iat": now, "exp": now + timedelta(days=JWT_TTL_DAYS)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGO)


def customer_cookie_name(store_id: str) -> str:
    store_hash = hashlib.sha256(store_id.encode()).hexdigest()[:20]
    return f"{CUSTOMER_COOKIE_PREFIX}{store_hash}"


def create_customer_token(customer_id: str, store_id: str, version: int = 0) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": customer_id, "store_id": store_id, "version": version, "typ": "customer", "iat": now,
               "exp": now + timedelta(days=JWT_TTL_DAYS)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGO)


def _token_from_request(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return request.cookies.get(COOKIE_NAME)


async def current_user(request: Request) -> dict:
    """JWT from the httpOnly cookie (browser) or an Authorization: Bearer header (API clients/tests)."""
    token = _token_from_request(request)
    if not token:
        raise HTTPException(401, "Please log in to continue")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your session has expired. Please log in again")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid session. Please log in again")
    if payload.get("typ", "seller") != "seller":
        raise HTTPException(401, "Please log in to your seller account")
    user = await db.users.find_one({"id": payload.get("sub")}, {"_id": 0, "password_hash": 0, "recovery": 0, "reset_sends": 0})
    if not user:
        raise HTTPException(401, "Account not found")
    if payload.get("version", 0) != user.get("session_version", 0):
        raise HTTPException(401, "Please log in again")
    return user


async def resolve_customer_store(store_slug: str, *, published_only: bool = False) -> dict:
    """Resolve untrusted URL context to an existing store document."""
    query: dict = {"slug": store_slug.strip().lower()}
    if published_only:
        query["status"] = "published"
    store = await db.websites.find_one(query, {"_id": 0, "id": 1, "slug": 1, "status": 1, "business.name": 1})
    if not store:
        raise HTTPException(404, "Shop not found")
    return store


async def current_customer(request: Request, store_slug: str = Query(..., min_length=1, max_length=100)) -> dict:
    """Authenticate a customer only in the store named by a validated slug."""
    store = await resolve_customer_store(store_slug)
    store_id = store["id"]
    token = request.cookies.get(customer_cookie_name(store_id))
    if not token:
        raise HTTPException(401, "Please log in as a customer to continue")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your customer session has expired. Please log in again")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid customer session. Please log in again")
    if payload.get("typ") != "customer" or payload.get("store_id") != store_id:
        raise HTTPException(401, "Please log in as a customer to continue")
    customer = await db.customers.find_one({"id": payload.get("sub"), "store_id": store_id},
                                          {"_id": 0, "password_hash": 0, "password_reset": 0})
    if not customer or payload.get("version", 0) != customer.get("session_version", 0):
        raise HTTPException(401, "Please log in again")
    customer["_store"] = store
    return customer


# ---------- in-memory sliding-window rate limiter (per process; fine for a single-instance MVP) ----------
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(bucket: str, limit: int, window_s: int):
    async def dep(request: Request):
        client = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
            request.client.host if request.client else "anon"
        )
        key = f"{bucket}:{client}"
        now = time.monotonic()
        q = _hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many requests. Please wait a moment and try again")
        q.append(now)

    return Depends(dep)
