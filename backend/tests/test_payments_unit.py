"""Unit tests for customer-owned order pricing and Razorpay security; provider calls are mocked."""
import hashlib
import hmac
import json
import uuid
from types import SimpleNamespace

import pytest
from fastapi import BackgroundTasks, HTTPException

from models.schemas import OrderCreateIn, OrderItemIn, OrderCustomerIn, OrderAccessIn, RazorpayVerifyIn
from routers import orders, payments


class Cursor:
    def __init__(self, docs): self.docs = docs
    async def to_list(self, _limit): return self.docs


class Collection:
    def __init__(self, docs=None): self.docs = docs or []; self.inserted = []; self.updated = []
    async def find_one(self, query, *_args): return next((d.copy() for d in self.docs if matches(d, query)), None)
    def find(self, *_args): return Cursor(self.docs)
    async def insert_one(self, doc): self.inserted.append(doc.copy()); self.docs.append(doc.copy())
    async def update_one(self, query, update):
        self.updated.append((query, update))
        for d in self.docs:
            if matches(d, query):
                d.update(update["$set"]); return SimpleNamespace(modified_count=1)
        return SimpleNamespace(modified_count=0)


def matches(doc, query):
    for key, expected in query.items():
        if key == "$and":
            if not all(matches(doc, child) for child in expected): return False
        elif key == "$or":
            if not any(matches(doc, child) for child in expected): return False
        elif isinstance(expected, dict):
            if "$in" in expected and doc.get(key) not in expected["$in"]: return False
            if "$exists" in expected and ((key in doc) is not expected["$exists"]): return False
            if "$ne" in expected and doc.get(key) == expected["$ne"]: return False
        elif doc.get(key) != expected:
            return False
    return True


@pytest.mark.asyncio
async def test_create_order_uses_database_price_and_converts_to_paise(monkeypatch):
    website = Collection([{"id": "site", "status": "published"}])
    products = Collection([{"id": "p1", "website_id": "site", "available": True, "name": "Tea", "price": 12.34, "unit": "pack"}])
    stored = Collection()
    monkeypatch.setattr(orders, "db", SimpleNamespace(websites=website, products=products, orders=stored))
    body = OrderCreateIn(website_id="site", payment_method="online", customer=OrderCustomerIn(full_name="A Buyer", mobile="9876543210", address="12 Main Street"),
                         items=[OrderItemIn(product_id="p1", quantity=3)], idempotency_key=uuid.uuid4().hex, access_token=uuid.uuid4().hex * 2)
    result = await orders.create_order(body, BackgroundTasks(), {"id": "customer-1", "store_id": "site", "email": "buyer@example.test"})
    assert result["total"] == 3702
    assert stored.inserted[0]["items"][0]["unit_price_paise"] == 1234
    assert stored.inserted[0]["items"][0]["quantity"] == 3
    assert "price" not in body.items[0].model_dump()


@pytest.mark.asyncio
async def test_create_order_rejects_foreign_or_unavailable_product(monkeypatch):
    monkeypatch.setattr(orders, "db", SimpleNamespace(websites=Collection([{"id": "site", "status": "published"}]),
                                                       products=Collection([]), orders=Collection()))
    body = OrderCreateIn(website_id="site", payment_method="cod", customer=OrderCustomerIn(full_name="A Buyer", mobile="9876543210", address="12 Main Street"),
                         items=[OrderItemIn(product_id="foreign", quantity=1)], idempotency_key=uuid.uuid4().hex, access_token=uuid.uuid4().hex * 2)
    with pytest.raises(HTTPException) as error: await orders.create_order(body, BackgroundTasks(), {"id": "customer-1", "store_id": "site", "email": "buyer@example.test"})
    assert error.value.status_code == 422


@pytest.mark.asyncio
async def test_cod_creates_confirmed_order_without_payment_session(monkeypatch):
    stored = Collection()
    monkeypatch.setattr(orders, "db", SimpleNamespace(websites=Collection([{"id": "site", "status": "published"}]),
        products=Collection([{"id": "p", "website_id": "site", "available": True, "name": "Item", "price": 5, "unit": None}]), orders=stored))
    body = OrderCreateIn(website_id="site", payment_method="cod", customer=OrderCustomerIn(full_name="A Buyer", mobile="9876543210", address="12 Main Street"),
                         items=[OrderItemIn(product_id="p", quantity=1)], idempotency_key=uuid.uuid4().hex, access_token=uuid.uuid4().hex * 2)
    result = await orders.create_order(body, BackgroundTasks(), {"id": "customer-1", "store_id": "site", "email": "buyer@example.test"})
    assert result["status"] == "pending" and result["payment_status"] == "pending"
    assert stored.inserted[0]["seller_status"] == "new"


def test_checkout_signature_valid_and_invalid():
    secret, order, payment = "secret", "order_123", "pay_456"
    sig = hmac.new(secret.encode(), f"{order}|{payment}".encode(), hashlib.sha256).hexdigest()
    assert payments.verify_checkout_signature(order, payment, sig, secret)
    assert not payments.verify_checkout_signature(order, payment, sig, "wrong")


def test_webhook_signature_uses_exact_raw_body():
    secret, raw = "webhook-secret", b'{ "event":"payment.captured" }'
    sig = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    assert payments.verify_webhook_signature(raw, sig, secret)
    assert not payments.verify_webhook_signature(json.dumps({"event": "payment.captured"}).encode(), sig, secret)


def test_razorpay_creation_is_gated_until_explicitly_enabled(monkeypatch):
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_public")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "private")
    monkeypatch.setenv("RAZORPAY_ENABLED", "false")
    with pytest.raises(HTTPException) as error: payments._client()
    assert error.value.status_code == 503
    monkeypatch.setenv("RAZORPAY_ENABLED", "true")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_private")
    with pytest.raises(HTTPException) as error: payments._client()
    assert error.value.status_code == 503
    monkeypatch.setenv("RAZORPAY_LIVE_ENABLED", "true")
    monkeypatch.setattr(payments.razorpay, "Client", lambda **_kwargs: object())
    assert payments._client()[0] == "rzp_live_private"


@pytest.mark.asyncio
async def test_verify_payment_requires_matching_order_access_and_signature(monkeypatch):
    secret = "server-secret"
    payment_id, remote_id = "pay_a", "order_a"
    access = "x" * 64
    digest = hmac.new(secret.encode(), f"{remote_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    order = {"id": "internal", "store_id": "site", "customer_id": "customer-1", "access_token_hash": orders.token_hash(access), "payment_method": "online", "razorpay_order_id": remote_id,
             "payment_status": "pending", "total": 2500, "currency": "INR"}
    collection = Collection([order])
    monkeypatch.setattr(payments, "db", SimpleNamespace(orders=collection))
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", secret)
    class Provider:
        class payment:
            @staticmethod
            def fetch(_payment): return {"order_id": remote_id, "amount": 2500, "currency": "INR", "status": "captured"}
    monkeypatch.setattr(payments, "_client", lambda: ("rzp_test", Provider()))
    request = RazorpayVerifyIn(order_id="internal", access_token=access, razorpay_order_id=remote_id, razorpay_payment_id=payment_id, razorpay_signature=digest)
    result = await payments.verify_payment(request, BackgroundTasks(), {"id": "customer-1", "store_id": "site"})
    assert result["payment_status"] == "paid"
    assert collection.docs[0]["status"] == "confirmed"


@pytest.mark.asyncio
async def test_verify_payment_rejects_invalid_signature(monkeypatch):
    access = "x" * 64
    collection = Collection([{"id": "internal", "store_id": "site", "customer_id": "customer-1", "access_token_hash": orders.token_hash(access), "payment_method": "online", "razorpay_order_id": "rz", "payment_status": "pending"}])
    monkeypatch.setattr(payments, "db", SimpleNamespace(orders=collection)); monkeypatch.setenv("RAZORPAY_KEY_SECRET", "secret")
    body = RazorpayVerifyIn(order_id="internal", access_token=access, razorpay_order_id="rz", razorpay_payment_id="pay", razorpay_signature="0" * 64)
    with pytest.raises(HTTPException) as error: await payments.verify_payment(body, BackgroundTasks(), {"id": "customer-1", "store_id": "site"})
    assert error.value.status_code == 400


@pytest.mark.asyncio
async def test_verify_payment_rejects_amount_mismatch(monkeypatch):
    access = "x" * 64; secret = "secret"; remote_id = "rz"; payment_id = "pay"
    digest = hmac.new(secret.encode(), f"{remote_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    collection = Collection([{"id": "internal", "store_id": "site", "customer_id": "customer-1", "access_token_hash": orders.token_hash(access), "payment_method": "online", "razorpay_order_id": remote_id,
                             "payment_status": "pending", "total": 2500, "currency": "INR"}])
    class Provider:
        class payment:
            @staticmethod
            def fetch(_id): return {"order_id": remote_id, "amount": 2501, "currency": "INR", "status": "captured"}
    monkeypatch.setattr(payments, "db", SimpleNamespace(orders=collection)); monkeypatch.setenv("RAZORPAY_KEY_SECRET", secret)
    monkeypatch.setattr(payments, "_client", lambda: ("key", Provider()))
    body = RazorpayVerifyIn(order_id="internal", access_token=access, razorpay_order_id=remote_id, razorpay_payment_id=payment_id, razorpay_signature=digest)
    with pytest.raises(HTTPException) as error: await payments.verify_payment(body, BackgroundTasks(), {"id": "customer-1", "store_id": "site"})
    assert error.value.status_code == 400


@pytest.mark.asyncio
async def test_captured_payment_after_expiry_enters_refund_review_without_claiming_refund(monkeypatch):
    stored = Collection([{"id": "late", "store_id": "site", "customer_id": "buyer", "payment_status": "pending", "seller_status": "expired", "status": "expired"}])
    monkeypatch.setattr(payments, "db", SimpleNamespace(orders=stored))
    await payments._record_captured_payment(stored.docs[0], "pay_late")
    assert stored.docs[0]["payment_status"] == "paid"
    assert stored.docs[0]["seller_status"] == "refund_pending"
    assert stored.docs[0]["status"] == "refund_review"
    assert "refund_status" not in stored.docs[0]


def test_invalid_quantity_is_rejected_by_schema():
    with pytest.raises(Exception): OrderItemIn(product_id="p", quantity=0)
