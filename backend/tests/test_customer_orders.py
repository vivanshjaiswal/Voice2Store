"""Customer identity, checkout authorization, reset-link secrecy and tenant isolation."""
import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from lib import security
from routers import auth, customers, orders, public
from services import customer_recovery


def _get(doc, path):
    value = doc
    for key in path.split("."):
        if not isinstance(value, dict) or key not in value:
            return None
        value = value[key]
    return value


def matches(doc, query):
    for key, expected in (query or {}).items():
        if key == "$and":
            if not all(matches(doc, child) for child in expected): return False
            continue
        if key == "$or":
            if not any(matches(doc, child) for child in expected): return False
            continue
        actual = _get(doc, key)
        if isinstance(expected, dict):
            if "$in" in expected and actual not in expected["$in"]: return False
            if "$ne" in expected and actual == expected["$ne"]: return False
            if "$exists" in expected and ((actual is not None) is not expected["$exists"]): return False
            if "$gt" in expected and (actual is None or actual <= expected["$gt"]): return False
            if "$lt" in expected and (actual is None or actual >= expected["$lt"]): return False
            if "$lte" in expected and (actual is None or actual > expected["$lte"]): return False
        elif actual != expected:
            return False
    return True


class Cursor:
    def __init__(self, docs): self.docs = list(docs)
    def sort(self, key, direction): self.docs.sort(key=lambda d: _get(d, key) or datetime.min.replace(tzinfo=timezone.utc), reverse=direction < 0); return self
    def skip(self, amount): self.docs = self.docs[amount:]; return self
    def limit(self, amount): self.docs = self.docs[:amount]; return self
    async def to_list(self, length): return [doc.copy() for doc in self.docs[:length]]


class Collection:
    def __init__(self, docs=()): self.docs = [doc.copy() for doc in docs]
    def find(self, query=None, *_args): return Cursor(doc for doc in self.docs if matches(doc, query or {}))
    async def find_one(self, query, *_args):
        doc = next((doc for doc in self.docs if matches(doc, query)), None)
        return doc.copy() if doc else None
    async def insert_one(self, doc): self.docs.append(doc.copy()); return SimpleNamespace(inserted_id=doc.get("id"))
    async def count_documents(self, query): return sum(matches(doc, query) for doc in self.docs)
    async def update_one(self, query, update):
        for doc in self.docs:
            if matches(doc, query): self._apply(doc, update); return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)
    async def update_many(self, query, update):
        count = 0
        for doc in self.docs:
            if matches(doc, query): self._apply(doc, update); count += 1
        return SimpleNamespace(matched_count=count, modified_count=count)
    @staticmethod
    def _apply(doc, update):
        doc.update(update.get("$set", {}))
        for key in update.get("$unset", {}): doc.pop(key, None)
        for key, value in update.get("$inc", {}).items(): doc[key] = doc.get(key, 0) + value


@pytest.fixture
def app_env(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "customer-test-secret-that-is-long-enough")
    for key in ("EMAIL_PROVIDER", "GOOGLE_APPS_SCRIPT_URL", "GOOGLE_APPS_SCRIPT_SECRET",
                "RESEND_API_KEY", "EMAIL_FROM", "SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD",
                "SMTP_FROM", "PUBLIC_APP_URL"):
        monkeypatch.delenv(key, raising=False)
    customer_store = Collection()
    seller_store = Collection()
    order_store = Collection()
    website_store = Collection([
        {"id": "site-1", "owner_id": "seller-1", "slug": "milk-shop", "template": "grocery", "status": "published",
         "business": {"name": "Milk Shop", "store_open": True}},
        {"id": "site-2", "owner_id": "seller-2", "slug": "shop-b", "template": "grocery", "status": "published",
         "business": {"name": "Shop B", "store_open": True}},
    ])
    product_store = Collection([
        {"id": "milk", "website_id": "site-1", "owner_id": "seller-1", "available": True, "name": "Milk", "price": 60, "unit": "litre"},
        {"id": "bread", "website_id": "site-2", "owner_id": "seller-2", "available": True, "name": "Bread", "price": 30, "unit": "loaf"},
    ])
    database = SimpleNamespace(customers=customer_store, users=seller_store, orders=order_store,
                               websites=website_store, products=product_store)
    monkeypatch.setattr(security, "db", database)
    monkeypatch.setattr(customers, "db", database)
    monkeypatch.setattr(customer_recovery, "db", database)
    monkeypatch.setattr(orders, "db", database)
    monkeypatch.setattr(public, "db", database)
    async def no_email(*_args): return None
    monkeypatch.setattr(orders, "send_order_email", no_email)
    app = FastAPI()
    app.include_router(auth.router)
    app.include_router(customers.router)
    app.include_router(orders.router)
    app.include_router(public.router)
    return app, database


@pytest.mark.asyncio
async def test_customer_registration_authenticates_only_customer_and_requires_checkout_login(app_env):
    app, database = app_env
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        body = {"name": "Customer One", "email": "customer.one@example.com", "password": "SecurePass123", "store_slug": "milk-shop"}
        blocked = await client.post("/orders?store_slug=milk-shop", json={"website_id": "site-1"})
        assert blocked.status_code == 401
        registered = await client.post("/customers/register", json=body)
        assert registered.status_code == 201
        assert "password_hash" not in registered.json()
        assert (await client.get("/customers/session?store_slug=milk-shop")).json()["customer"]["id"] == registered.json()["id"]
        # The customer cookie cannot be interpreted as a seller session.
        assert (await client.get("/auth/session")).json()["user"] is None
        assert (await client.get("/seller/orders")).status_code == 401

        # A seller cookie alone cannot be interpreted as a customer session.
        database.users.docs.append({"id": "seller-1", "name": "Shop Owner", "email": "seller@example.com",
                                    "session_version": 0})
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as seller_client:
            seller_client.cookies.set(security.COOKIE_NAME, security.create_token("seller-1"))
            assert (await seller_client.get("/customers/me?store_slug=milk-shop")).status_code == 401


@pytest.mark.asyncio
async def test_order_snapshot_and_customer_order_isolation(app_env):
    app, database = app_env
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        first = await client.post("/customers/register", json={"name": "Buyer One", "email": "one@example.com", "password": "SecurePass123", "store_slug": "milk-shop"})
        customer_id = first.json()["id"]
        payload = {"website_id": "site-1", "payment_method": "cod",
                   "customer": {"full_name": "Buyer One", "mobile": "9876543210", "address": "12 Main Street, Pune"},
                   "items": [{"product_id": "milk", "quantity": 2}], "idempotency_key": uuid.uuid4().hex,
                   "access_token": uuid.uuid4().hex * 2}
        created = await client.post("/orders?store_slug=milk-shop", json=payload)
        assert created.status_code == 201, created.text
        stored = database.orders.docs[0]
        assert stored["customer_id"] == customer_id
        assert stored["items"][0]["name"] == "Milk" and stored["items"][0]["unit"] == "litre"
        assert stored["items"][0]["unit_price_paise"] == 6000 and stored["total"] == 12000
        customer_orders = (await client.get("/customers/me/orders?store_slug=milk-shop")).json()["orders"]
        assert customer_orders[0]["order_id"] == created.json()["order_id"]
        assert customer_orders[0]["store_slug"] == "milk-shop"
        second = await client.post("/customers/register", json={"name": "Buyer Two", "email": "two@example.com", "password": "SecurePass123", "store_slug": "milk-shop"})
        assert second.status_code == 201
        assert (await client.get("/customers/me/orders?store_slug=milk-shop")).json()["orders"] == []
        assert (await client.get(f"/customers/me/orders/{created.json()['order_id']}?store_slug=milk-shop")).status_code == 404


@pytest.mark.asyncio
async def test_legacy_product_without_availability_is_visible_and_orderable(app_env):
    app, database = app_env
    database.products.docs.append({"id": "legacy-rice", "website_id": "site-1", "owner_id": "seller-1",
                                   "name": "Rice", "price": 25, "unit": "packet"})
    public_products = await public._public_products("site-1")
    legacy = next(product for product in public_products if product["id"] == "legacy-rice")
    assert legacy["available"] is True

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        registered = await client.post("/customers/register", json={"name": "Legacy Buyer", "email": "legacy@example.com",
                                          "password": "SecurePass123", "store_slug": "milk-shop"})
        assert registered.status_code == 201
        created = await client.post("/orders?store_slug=milk-shop", json={
            "website_id": "site-1", "payment_method": "cod",
            "customer": {"full_name": "Legacy Buyer", "mobile": "9876543210", "address": "1 Market Road"},
            "items": [{"product_id": "legacy-rice", "quantity": 2}],
            "idempotency_key": uuid.uuid4().hex, "access_token": uuid.uuid4().hex * 2,
        })
        assert created.status_code == 201, created.text
        assert created.json()["items"][0]["unit"] == "packet"
        assert created.json()["items"][0]["quantity"] == 2
        assert created.json()["total"] == 5000


@pytest.mark.asyncio
async def test_customer_accounts_and_orders_are_isolated_between_stores(app_env):
    app, database = app_env
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as shop_a, \
            httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as shop_b:
        email = "shared@example.com"
        a = await shop_a.post("/customers/register", json={"name": "Shop A Buyer", "email": email,
                              "password": "SecurePass123", "store_slug": "milk-shop"})
        assert a.status_code == 201, a.text
        duplicate_a = await shop_a.post("/customers/register", json={"name": "Duplicate", "email": email,
                                        "password": "SecurePass123", "store_slug": "milk-shop"})
        assert duplicate_a.status_code == 409
        a_order = await shop_a.post("/orders?store_slug=milk-shop", json={
            "website_id": "site-1", "payment_method": "cod",
            "customer": {"full_name": "Shop A Buyer", "mobile": "9876543210", "address": "Shop A delivery address"},
            "items": [{"product_id": "milk", "quantity": 2}], "idempotency_key": uuid.uuid4().hex,
            "access_token": uuid.uuid4().hex * 2,
        })
        assert a_order.status_code == 201, a_order.text
        assert (await shop_a.get("/customers/me/orders?store_slug=milk-shop")).json()["orders"][0]["order_id"] == a_order.json()["order_id"]
        await shop_a.post("/customers/logout?store_slug=milk-shop")
        a_login = await shop_a.post("/customers/login", json={"email": email,
                                    "password": "SecurePass123", "store_slug": "milk-shop"})
        assert a_login.status_code == 200
        assert (await shop_a.get("/customers/me/orders?store_slug=milk-shop")).json()["orders"][0]["order_id"] == a_order.json()["order_id"]

        # Shop A credentials do not create an identity or authenticate in Shop B.
        wrong_shop_login = await shop_b.post("/customers/login", json={"email": email,
                                           "password": "SecurePass123", "store_slug": "shop-b"})
        assert wrong_shop_login.status_code == 401
        b = await shop_b.post("/customers/register", json={"name": "Shop B Buyer", "email": email,
                              "password": "DifferentPass123", "store_slug": "shop-b"})
        assert b.status_code == 201, b.text
        assert a.json()["id"] != b.json()["id"]
        assert (await shop_b.get("/customers/me/orders?store_slug=shop-b")).json()["orders"] == []

        b_order = await shop_b.post("/orders?store_slug=shop-b", json={
            "website_id": "site-2", "payment_method": "cod",
            "customer": {"full_name": "Shop B Buyer", "mobile": "9876543211", "address": "Shop B delivery address"},
            "items": [{"product_id": "bread", "quantity": 1}], "idempotency_key": uuid.uuid4().hex,
            "access_token": uuid.uuid4().hex * 2,
        })
        assert b_order.status_code == 201, b_order.text
        assert (await shop_a.get("/customers/me/orders?store_slug=milk-shop")).json()["orders"][0]["order_id"] == a_order.json()["order_id"]
        assert (await shop_b.get("/customers/me/orders?store_slug=shop-b")).json()["orders"][0]["order_id"] == b_order.json()["order_id"]

        # Each client carries one store's cookie; changing URL context cannot expose the other tenant.
        assert (await shop_a.get(f"/customers/me/orders/{b_order.json()['order_id']}?store_slug=shop-b")).status_code == 401
        assert (await shop_b.get(f"/customers/me/orders/{a_order.json()['order_id']}?store_slug=milk-shop")).status_code == 401
        # Even if a Shop B JWT is deliberately put in the Shop A cookie slot, its store claim fails.
        shop_a_cookie = security.customer_cookie_name("site-1")
        shop_b_cookie = security.customer_cookie_name("site-2")
        shop_a.cookies.set(shop_a_cookie, shop_b.cookies.get(shop_b_cookie))
        assert (await shop_a.get(f"/customers/me/orders?store_slug=milk-shop")).status_code == 401
        shop_a.cookies.delete(shop_a_cookie)
        assert (await shop_a.post("/orders?store_slug=shop-b", json={"website_id": "site-2"})).status_code == 401
        assert sum(o["store_id"] == "site-1" for o in database.orders.docs) == 1
        assert sum(o["store_id"] == "site-2" for o in database.orders.docs) == 1


@pytest.mark.asyncio
async def test_reset_link_token_is_hashed_single_use_and_changes_only_customer_password(app_env, monkeypatch):
    app, database = app_env
    sent = []
    monkeypatch.setattr(customer_recovery, "_send_link", lambda email, token, slug: sent.append((email, token, slug)))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        registered = await client.post("/customers/register", json={"name": "Reset Buyer", "email": "reset@example.com", "password": "SecurePass123", "store_slug": "milk-shop"})
        assert registered.status_code == 201
        response = await client.post("/customers/forgot-password", json={"email": "reset@example.com", "store_slug": "milk-shop"})
        assert response.status_code == 202
        await customer_recovery.issue("reset@example.com", "site-1", "milk-shop")
        assert len(sent) == 1
        token = sent[0][1]
        record = database.customers.docs[0]["password_reset"]
        assert record["digest"] == hashlib.sha256(token.encode()).hexdigest()
        assert token not in str(record)
        reset = await client.post("/customers/reset-password", json={"token": token, "password": "ChangedPass456", "store_slug": "milk-shop"})
        assert reset.status_code == 204
        again = await client.post("/customers/reset-password", json={"token": token, "password": "AnotherPass789", "store_slug": "milk-shop"})
        assert again.status_code == 400
        await client.post("/customers/logout?store_slug=milk-shop")
        assert (await client.post("/customers/login", json={"email": "reset@example.com", "password": "SecurePass123", "store_slug": "milk-shop"})).status_code == 401
        assert (await client.post("/customers/login", json={"email": "reset@example.com", "password": "ChangedPass456", "store_slug": "milk-shop"})).status_code == 200


@pytest.mark.asyncio
async def test_closed_store_rejects_order_creation(app_env):
    app, database = app_env
    database.websites.docs[0]["business"]["store_open"] = False
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        await client.post("/customers/register", json={"name": "Buyer", "email": "closed@example.com", "password": "SecurePass123", "store_slug": "milk-shop"})
        payload = {"website_id": "site-1", "payment_method": "cod",
                   "customer": {"full_name": "Buyer", "mobile": "9876543210", "address": "12 Main Street, Pune"},
                   "items": [{"product_id": "milk", "quantity": 1}], "idempotency_key": uuid.uuid4().hex,
                   "access_token": uuid.uuid4().hex * 2}
        result = await client.post("/orders?store_slug=milk-shop", json=payload)
        assert result.status_code == 409 and "closed" in result.text.lower()


@pytest.mark.asyncio
async def test_public_store_directory_lists_only_published_safe_fields(app_env):
    app, database = app_env
    database.websites.docs.append({"id": "draft-1", "owner_id": "seller-1", "slug": None, "status": "draft",
                                   "template": "grocery", "business": {"name": "Private Draft", "category": "grocery"}})
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/public/sites")
        assert response.status_code == 200
        body = response.json()
        assert [store["id"] for store in body["stores"]] == ["site-1", "site-2"]
        assert body["stores"][0]["name"] == "Milk Shop"
        assert "owner_id" not in body["stores"][0]


@pytest.mark.asyncio
async def test_unanswered_order_deadline_expires_atomically_and_paid_payment_goes_to_review(app_env):
    _app, database = app_env
    now = datetime.now(timezone.utc)
    database.orders.docs.extend([
        {"id": "stale-unpaid", "seller_status": "new", "payment_status": "pending", "response_deadline": now - timedelta(seconds=1)},
        {"id": "stale-paid", "seller_status": "new", "payment_status": "paid", "response_deadline": now - timedelta(seconds=1)},
        {"id": "fresh", "seller_status": "new", "payment_status": "pending", "response_deadline": now + timedelta(minutes=1)},
    ])
    await orders.expire_stale_orders_once(now)
    state = {order["id"]: order for order in database.orders.docs}
    assert state["stale-unpaid"]["seller_status"] == "expired"
    assert state["stale-paid"]["seller_status"] == "refund_pending" and state["stale-paid"]["payment_status"] == "paid"
    assert state["fresh"]["seller_status"] == "new"
