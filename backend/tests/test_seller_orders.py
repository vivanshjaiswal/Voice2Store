"""Seller order dashboard security, snapshots, metrics, and fulfillment transitions."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import httpx
import pytest
from fastapi import FastAPI

from lib.security import current_user
from routers import orders


def matches(doc: dict, query: dict) -> bool:
    for key, expected in query.items():
        if key == "$and":
            if not all(matches(doc, part) for part in expected):
                return False
        elif key == "$or":
            if not any(matches(doc, part) for part in expected):
                return False
        elif isinstance(expected, dict):
            if "$in" in expected and doc.get(key) not in expected["$in"]:
                return False
            if "$exists" in expected and ((key in doc) is not expected["$exists"]):
                return False
            if "$ne" in expected and doc.get(key) == expected["$ne"]:
                return False
            if "$lte" in expected and (doc.get(key) is None or doc.get(key) > expected["$lte"]):
                return False
            if "$gt" in expected and (doc.get(key) is None or doc.get(key) <= expected["$gt"]):
                return False
        elif doc.get(key) != expected:
            return False
    return True


class Cursor:
    def __init__(self, docs):
        self.docs = list(docs)

    def sort(self, key, direction):
        self.docs.sort(key=lambda d: d.get(key) or datetime.min.replace(tzinfo=timezone.utc), reverse=direction < 0)
        return self

    def skip(self, amount):
        self.docs = self.docs[amount:]
        return self

    def limit(self, amount):
        self.docs = self.docs[:amount]
        return self

    async def to_list(self, length):
        return [doc.copy() for doc in self.docs[:length]]


class Collection:
    def __init__(self, docs=()):
        self.docs = [doc.copy() for doc in docs]

    def find(self, query=None, _projection=None):
        query = query or {}
        return Cursor(doc for doc in self.docs if matches(doc, query))

    async def find_one(self, query, *_args):
        return next((doc.copy() for doc in self.docs if matches(doc, query)), None)

    async def count_documents(self, query):
        return sum(matches(doc, query) for doc in self.docs)

    async def update_one(self, query, update):
        for doc in self.docs:
            if matches(doc, query):
                doc.update(update["$set"])
                return SimpleNamespace(modified_count=1)
        return SimpleNamespace(modified_count=0)

    async def update_many(self, query, update):
        count = 0
        for doc in self.docs:
            if matches(doc, query):
                doc.update(update["$set"])
                count += 1
        return SimpleNamespace(modified_count=count)

    def aggregate(self, pipeline):
        website_ids = pipeline[0]["$match"]["store_id"]["$in"]
        docs = [doc for doc in self.docs if doc.get("store_id") in website_ids]
        statuses = [doc.get("seller_status", "new") for doc in docs]
        excluded = {"rejected", "cancelled", "expired", "refund_pending"}
        accepted = {"accepted", "processing", "ready", "shipped", "delivered"}
        sales = [doc for doc in docs if doc.get("seller_status", "new") not in excluded and
                 (doc.get("seller_status", "new") in accepted or doc.get("payment_status") == "paid")]
        now_local = datetime.now(timezone.utc).astimezone(ZoneInfo("Asia/Kolkata"))
        today_start = now_local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
        tomorrow_start = (now_local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)).astimezone(timezone.utc)
        today_sales = [doc for doc in sales if today_start <= doc.get("created_at") < tomorrow_start]
        result = [{
            "total_orders": len(docs),
            "new_orders": sum(status == "new" for status in statuses),
            "pending_orders": sum(status in {"accepted", "processing", "ready", "shipped"} for status in statuses),
            "completed_orders": sum(status == "delivered" for status in statuses),
            "cancelled_orders": sum(status in {"rejected", "cancelled"} for status in statuses),
            "total_sales_paise": sum(doc.get("total", 0) for doc in sales),
            "today_sales_paise": sum(doc.get("total", 0) for doc in today_sales),
            "unread_orders": sum(status == "new" for status in statuses),
        }] if docs else []
        return Cursor(result)


def order_doc(order_id="ord-own", website_id="site-own", **overrides):
    created_at = overrides.get("created_at", datetime.now(timezone.utc))
    return {
        "id": order_id, "website_id": website_id, "store_id": website_id,
        "customer": {"full_name": "A Buyer", "mobile": "9876543210", "address": "12 Main Street, Pune", "landmark": "Near park"},
        "items": [{"product_id": "milk", "name": "Milk", "unit_price_paise": 6000, "quantity": 2,
                   "line_total_paise": 12000, "unit": "litre"}],
        "subtotal": 12000, "shipping": 0, "total": 12000, "currency": "INR",
        "payment_method": "cod", "payment_status": "pending", "status": "confirmed",
        "seller_status": "new", "created_at": created_at,
        "updated_at": created_at, **overrides,
    }


@pytest.fixture
def seller_api(monkeypatch):
    websites = Collection([
        {"id": "site-own", "owner_id": "seller-a", "business": {"name": "Seller A Grocery"}},
        {"id": "site-other", "owner_id": "seller-b", "business": {"name": "Seller B Store"}},
    ])
    stored_orders = Collection([
        order_doc(), order_doc("ord-other", "site-other", customer={"full_name": "Other buyer", "mobile": "9876543211", "address": "Other address", "landmark": ""}),
    ])
    monkeypatch.setattr(orders, "db", SimpleNamespace(websites=websites, orders=stored_orders))
    app = FastAPI()
    app.include_router(orders.router)
    app.dependency_overrides[current_user] = lambda: {"id": "seller-a"}
    return app, stored_orders


@pytest.mark.asyncio
async def test_seller_list_is_scoped_and_returns_historical_order_details(seller_api):
    app, _ = seller_api
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/seller/orders?status=new")
        assert response.status_code == 200
        body = response.json()
        assert body["total_matching"] == 1
        assert [order["order_id"] for order in body["orders"]] == ["ord-own"]
        order = body["orders"][0]
        assert order["store_name"] == "Seller A Grocery"
        assert order["customer"]["mobile"] == "9876543210"
        assert order["items"][0] == {"product_id": "milk", "name": "Milk", "unit_price_paise": 6000,
                                    "quantity": 2, "line_total_paise": 12000, "unit": "litre"}
        assert order["total"] == 12000 and order["seller_status"] == "new"
        assert (await client.get("/seller/orders?website_id=site-other")).status_code == 404


@pytest.mark.asyncio
async def test_seller_status_transitions_persist_and_summary_counts_are_correct(seller_api):
    app, stored = seller_api
    stored.docs[0]["payment_status"] = "paid"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        for status in ("accepted", "processing", "delivered"):
            response = await client.patch("/seller/orders/ord-own/status", json={"status": status})
            assert response.status_code == 200, response.text
            assert response.json()["seller_status"] == status
        saved = await stored.find_one({"id": "ord-own"})
        assert saved["seller_status"] == "delivered"
        response = await client.get("/seller/orders/summary")
        assert response.status_code == 200
        summary = response.json()
        assert summary["total_orders"] == 1
        assert summary["new_orders"] == 0
        assert summary["completed_orders"] == 1
        assert summary["total_sales_paise"] == 12000
        assert summary["today_sales_paise"] == 12000


@pytest.mark.asyncio
async def test_accepted_order_counts_as_sales_and_online_payment_does_not_double_count(seller_api):
    app, stored = seller_api
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        accepted = await client.patch("/seller/orders/ord-own/status", json={"status": "accepted"})
        assert accepted.status_code == 200, accepted.text
        summary = (await client.get("/seller/orders/summary")).json()
        assert summary["total_sales_paise"] == 12000
        assert summary["today_sales_paise"] == 12000

        # Capturing payment later keeps the same order value; it is not added twice.
        stored.docs[0]["payment_status"] = "paid"
        summary = (await client.get("/seller/orders/summary")).json()
        assert summary["total_sales_paise"] == 12000
        assert summary["today_sales_paise"] == 12000


@pytest.mark.asyncio
async def test_paid_online_order_counts_before_seller_acceptance(seller_api):
    app, stored = seller_api
    stored.docs[0]["payment_method"] = "online"
    stored.docs[0]["payment_status"] = "paid"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        summary = (await client.get("/seller/orders/summary")).json()
        assert summary["new_orders"] == 1
        assert summary["total_sales_paise"] == 12000
        assert summary["today_sales_paise"] == 12000


@pytest.mark.asyncio
async def test_cancelled_accepted_order_is_removed_from_total_and_today_sales(seller_api):
    app, _stored = seller_api
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        accepted = await client.patch("/seller/orders/ord-own/status", json={"status": "accepted"})
        assert accepted.status_code == 200, accepted.text
        before = (await client.get("/seller/orders/summary")).json()
        assert before["today_sales_paise"] == 12000
        cancelled = await client.patch("/seller/orders/ord-own/status", json={"status": "cancelled"})
        assert cancelled.status_code == 200, cancelled.text
        after = (await client.get("/seller/orders/summary")).json()
        assert after["total_sales_paise"] == 0
        assert after["today_sales_paise"] == 0


@pytest.mark.asyncio
async def test_invalid_transitions_paid_cancellation_and_foreign_updates_are_rejected(seller_api):
    app, stored = seller_api
    stored.docs[0]["payment_status"] = "paid"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        invalid = await client.patch("/seller/orders/ord-own/status", json={"status": "delivered"})
        assert invalid.status_code == 409
        paid_cancel = await client.patch("/seller/orders/ord-own/status", json={"status": "cancelled"})
        assert paid_cancel.status_code == 409
        foreign = await client.patch("/seller/orders/ord-other/status", json={"status": "accepted"})
        assert foreign.status_code == 404
        assert stored.docs[0]["payment_status"] == "paid"
        assert stored.docs[0]["seller_status"] == "new"


@pytest.mark.asyncio
async def test_cod_payment_can_be_recorded_after_delivery_once(seller_api):
    app, stored = seller_api
    stored.docs[0]["seller_status"] = "delivered"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/seller/orders/ord-own/collect-cod")
        assert response.status_code == 200
        assert response.json()["payment_status"] == "paid"
        assert stored.docs[0]["payment_received_by"] == "seller-a"
        repeated = await client.post("/seller/orders/ord-own/collect-cod")
        assert repeated.status_code == 409
        summary = (await client.get("/seller/orders/summary")).json()
        assert summary["total_sales_paise"] == 12000


@pytest.mark.asyncio
async def test_order_after_response_deadline_cannot_be_accepted(seller_api):
    app, stored = seller_api
    stored.docs[0]["response_deadline"] = datetime.now(timezone.utc)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.patch("/seller/orders/ord-own/status", json={"status": "accepted"})
        assert response.status_code == 409
        assert stored.docs[0]["seller_status"] == "expired"


@pytest.mark.asyncio
async def test_seller_order_routes_require_authentication(seller_api):
    app, _ = seller_api
    app.dependency_overrides.clear()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/seller/orders")
        assert response.status_code == 401
