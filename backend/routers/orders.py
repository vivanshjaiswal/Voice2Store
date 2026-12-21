"""Customer order creation/retrieval and seller-side order management."""
import hashlib
import hmac
import os
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pymongo.errors import DuplicateKeyError

from lib.db import db
from lib.security import current_customer, current_user, rate_limit
from models.schemas import (OrderAccessIn, OrderCreateIn, SellerOrderFilter, SellerOrderList,
                            SellerOrderListItem, SellerOrderStatus, SellerOrderStatusUpdate, SellerOrderSummary)
from services.customer_notifications import send_order_email
from services.email_delivery import configured as email_configured

router = APIRouter(tags=["orders"])
SALES_TIMEZONE = ZoneInfo("Asia/Kolkata")

SELLER_TRANSITIONS: dict[str, set[str]] = {
    "new": {"accepted", "rejected", "cancelled"},
    "accepted": {"processing", "ready", "shipped", "rejected", "cancelled"},
    "processing": {"ready", "shipped", "delivered", "cancelled"},
    "ready": {"delivered", "cancelled"},
    "shipped": {"delivered"},
    "delivered": set(),
    "rejected": set(),
    "cancelled": set(),
    "expired": set(),
    "refund_pending": set(),
}


def effective_seller_status(order: dict) -> SellerOrderStatus:
    # Existing orders predate seller fulfillment tracking and enter the seller queue as new.
    status = order.get("seller_status", "new")
    return status if status in {"new", "accepted", "processing", "ready", "shipped", "delivered", "rejected", "cancelled", "expired", "refund_pending"} else "new"


async def expire_stale_orders_once(now: datetime | None = None) -> None:
    """Atomically close unanswered orders. Captured payments enter review without being altered."""
    now = now or datetime.now(timezone.utc)
    base = {"seller_status": "new", "response_deadline": {"$lte": now}}
    await db.orders.update_many({**base, "payment_status": {"$ne": "paid"}},
                                {"$set": {"seller_status": "expired", "status": "expired", "updated_at": now}})
    await db.orders.update_many({**base, "payment_status": "paid"},
                                {"$set": {"seller_status": "refund_pending", "status": "refund_review", "updated_at": now}})
    if email_configured("resend"):
        pending = await db.orders.find({"seller_status": {"$in": ["expired", "refund_pending"]},
                                        "expiration_email_attempted_at": {"$exists": False}}, {"_id": 0}).to_list(200)
        for order in pending:
            event = "refund_review" if order.get("seller_status") == "refund_pending" else "expired"
            claimed = await db.orders.update_one({"id": order["id"], "expiration_email_attempted_at": {"$exists": False}},
                                                  {"$set": {"expiration_email_attempted_at": now}})
            if claimed.modified_count:
                import asyncio
                asyncio.create_task(send_order_email(order, event))


def response_deadline_seconds() -> int:
    try:
        configured = int(os.getenv("SELLER_RESPONSE_DEADLINE_SECONDS", "120"))
    except (TypeError, ValueError):
        configured = 120
    return min(900, max(30, configured))


async def _seller_websites(user: dict) -> tuple[list[str], dict[str, str]]:
    sites = await db.websites.find({"owner_id": user["id"]}, {"_id": 0, "id": 1, "business.name": 1}).to_list(200)
    names = {site["id"]: site.get("business", {}).get("name", "Shop") for site in sites}
    return list(names), names


def _seller_view(order: dict, names: dict[str, str]) -> dict:
    created_at = order["created_at"]
    updated_at = order.get("updated_at")
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    if updated_at is not None and updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=timezone.utc)
    return {
        "order_id": order["id"], "website_id": order["website_id"],
        "store_name": names.get(order["website_id"], "Shop"), "customer": order["customer"],
        "items": order["items"], "subtotal": order["subtotal"], "shipping": order.get("shipping", 0),
        "total": order["total"], "currency": order.get("currency", "INR"),
        "payment_method": order["payment_method"], "payment_status": order["payment_status"],
        "checkout_status": order.get("status", "pending"), "seller_status": effective_seller_status(order),
        "created_at": created_at, "updated_at": updated_at, "response_deadline": order.get("response_deadline"),
    }


async def _seller_summary_for_sites(website_ids: list[str]) -> SellerOrderSummary:
    if not website_ids:
        return SellerOrderSummary(total_orders=0, new_orders=0, pending_orders=0, completed_orders=0,
                                  cancelled_orders=0, total_sales_paise=0, today_sales_paise=0, unread_orders=0)
    seller_status = {"$ifNull": ["$seller_status", "new"]}
    sales_eligible = {"$and": [
        {"$or": [
            {"$in": [seller_status, ["accepted", "processing", "ready", "shipped", "delivered"]]},
            {"$eq": ["$payment_status", "paid"]},
        ]},
        {"$not": [{"$in": [seller_status, ["rejected", "cancelled", "expired", "refund_pending"]]}]},
    ]}
    now_local = datetime.now(timezone.utc).astimezone(SALES_TIMEZONE)
    today_start = now_local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    tomorrow_start = (now_local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)).astimezone(timezone.utc)
    pipeline = [
        {"$match": {"store_id": {"$in": website_ids}}},
        {"$group": {
            "_id": None,
            "total_orders": {"$sum": 1},
            "new_orders": {"$sum": {"$cond": [{"$eq": [seller_status, "new"]}, 1, 0]}},
            "pending_orders": {"$sum": {"$cond": [{"$in": [seller_status, ["accepted", "processing", "ready", "shipped"]]}, 1, 0]}},
            "completed_orders": {"$sum": {"$cond": [{"$eq": [seller_status, "delivered"]}, 1, 0]}},
            "cancelled_orders": {"$sum": {"$cond": [{"$in": [seller_status, ["rejected", "cancelled"]]}, 1, 0]}},
            "total_sales_paise": {"$sum": {"$cond": [sales_eligible, {"$ifNull": ["$total", 0]}, 0]}},
            "today_sales_paise": {"$sum": {"$cond": [{"$and": [sales_eligible,
                {"$gte": ["$created_at", today_start]}, {"$lt": ["$created_at", tomorrow_start]}]},
                {"$ifNull": ["$total", 0]}, 0]}},
        }},
        {"$project": {"_id": 0, "unread_orders": "$new_orders", "total_orders": 1, "new_orders": 1,
                       "pending_orders": 1, "completed_orders": 1, "cancelled_orders": 1, "total_sales_paise": 1,
                       "today_sales_paise": 1}},
    ]
    rows = await db.orders.aggregate(pipeline).to_list(1)
    if not rows:
        return SellerOrderSummary(total_orders=0, new_orders=0, pending_orders=0, completed_orders=0,
                                  cancelled_orders=0, total_sales_paise=0, today_sales_paise=0, unread_orders=0)
    return SellerOrderSummary(**rows[0])


@router.get("/seller/orders/summary", response_model=SellerOrderSummary)
async def seller_order_summary(user: dict = Depends(current_user)):
    await expire_stale_orders_once()
    website_ids, _ = await _seller_websites(user)
    return await _seller_summary_for_sites(website_ids)


@router.get("/seller/orders", response_model=SellerOrderList)
async def list_seller_orders(
    status: SellerOrderFilter | None = None,
    website_id: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    user: dict = Depends(current_user),
):
    await expire_stale_orders_once()
    website_ids, names = await _seller_websites(user)
    if website_id is not None:
        if website_id not in names:
            raise HTTPException(404, "Website not found")
        website_ids = [website_id]
    summary = await _seller_summary_for_sites(website_ids)
    if not website_ids:
        return SellerOrderList(orders=[], total_matching=0, offset=offset, limit=limit, has_more=False, summary=summary)

    base_filter: dict = {"store_id": {"$in": website_ids}}
    if status == "new":
        order_filter = {"$and": [base_filter, {"$or": [{"seller_status": "new"}, {"seller_status": {"$exists": False}}]}]}
    elif status == "processing":
        order_filter = {**base_filter, "seller_status": {"$in": ["accepted", "processing", "ready", "shipped"]}}
    elif status == "completed":
        order_filter = {**base_filter, "seller_status": "delivered"}
    elif status == "cancelled":
        order_filter = {**base_filter, "seller_status": {"$in": ["cancelled", "rejected", "expired", "refund_pending"]}}
    else:
        order_filter = base_filter
    total_matching = await db.orders.count_documents(order_filter)
    page = await db.orders.find(order_filter, {"_id": 0}).sort("created_at", -1).skip(offset).limit(limit + 1).to_list(limit + 1)
    has_more = len(page) > limit
    return SellerOrderList(
        orders=[SellerOrderListItem(**_seller_view(order, names)) for order in page[:limit]],
        total_matching=total_matching, offset=offset, limit=limit, has_more=has_more,
        summary=summary,
    )


@router.patch("/seller/orders/{order_id}/status", response_model=SellerOrderListItem)
async def update_seller_order_status(order_id: str, body: SellerOrderStatusUpdate,
                                     tasks: BackgroundTasks, user: dict = Depends(current_user)):
    await expire_stale_orders_once()
    website_ids, names = await _seller_websites(user)
    if not website_ids:
        raise HTTPException(404, "Order not found")
    order = await db.orders.find_one({"id": order_id, "store_id": {"$in": website_ids}}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")

    current = effective_seller_status(order)
    if body.status not in SELLER_TRANSITIONS[current]:
        raise HTTPException(409, f"Order cannot move from {current} to {body.status}")
    if body.status in {"rejected", "cancelled"} and order.get("payment_status") == "paid":
        raise HTTPException(409, "Paid orders cannot be rejected or cancelled here; handle the refund first")

    status_match = {"$or": [{"seller_status": "new"}, {"seller_status": {"$exists": False}}]} if current == "new" else {"seller_status": current}
    update_filter = {"$and": [{"id": order_id, "store_id": {"$in": website_ids}}, status_match]}
    if current == "new":
        update_filter["$and"].append({"$or": [{"response_deadline": {"$gt": datetime.now(timezone.utc)}},
                                               {"response_deadline": {"$exists": False}}]})
    if body.status in {"rejected", "cancelled"}:
        update_filter["$and"].append({"payment_status": {"$ne": "paid"}})
    result = await db.orders.update_one(update_filter, {"$set": {"seller_status": body.status,
                                                                  "updated_at": datetime.now(timezone.utc)}})
    if not result.modified_count:
        raise HTTPException(409, "The order changed or can no longer be updated. Refresh and try again")
    order = await db.orders.find_one({"id": order_id, "store_id": {"$in": website_ids}}, {"_id": 0})
    tasks.add_task(send_order_email, order.copy(), body.status)
    return SellerOrderListItem(**_seller_view(order, names))


@router.post("/seller/orders/{order_id}/collect-cod", response_model=SellerOrderListItem)
async def record_cod_payment_received(order_id: str, tasks: BackgroundTasks, user: dict = Depends(current_user)):
    """Record cash received for a delivered COD order; completed payments are immutable."""
    website_ids, names = await _seller_websites(user)
    if not website_ids:
        raise HTTPException(404, "Order not found")
    order_filter = {"id": order_id, "store_id": {"$in": website_ids}}
    order = await db.orders.find_one(order_filter, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    if order.get("payment_method") != "cod":
        raise HTTPException(409, "Only cash-on-delivery payments can be recorded by the seller")
    if effective_seller_status(order) != "delivered":
        raise HTTPException(409, "Record COD payment after the order is delivered")
    if order.get("payment_status") != "pending":
        raise HTTPException(409, "This payment is already completed or cannot be changed")

    now = datetime.now(timezone.utc)
    result = await db.orders.update_one(
        {"$and": [order_filter, {"payment_method": "cod", "payment_status": "pending", "seller_status": "delivered"}]},
        {"$set": {"payment_status": "paid", "payment_received_at": now,
                  "payment_received_by": user["id"], "updated_at": now}},
    )
    if not result.modified_count:
        raise HTTPException(409, "The payment changed or was already recorded. Refresh and try again")
    order = await db.orders.find_one(order_filter, {"_id": 0})
    tasks.add_task(send_order_email, order.copy(), "paid")
    return SellerOrderListItem(**_seller_view(order, names))


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def order_view(order: dict) -> dict:
    return {"order_id": order["id"], "status": order["status"], "payment_status": order["payment_status"],
            "payment_method": order["payment_method"], "subtotal": order["subtotal"],
            "shipping": order["shipping"], "total": order["total"], "currency": order["currency"],
            "items": order["items"], "created_at": order["created_at"]}


@router.post("/orders", status_code=201, dependencies=[rate_limit("orders", 10, 60)])
async def create_order(body: OrderCreateIn, tasks: BackgroundTasks, customer: dict = Depends(current_customer)):
    store_id = customer["store_id"]
    if body.website_id != store_id:
        raise HTTPException(403, "This customer session belongs to a different shop")
    existing = await db.orders.find_one({"store_id": store_id, "customer_id": customer["id"],
                                         "idempotency_key": body.idempotency_key}, {"_id": 0})
    if existing:
        if not hmac.compare_digest(existing["access_token_hash"], token_hash(body.access_token)):
            raise HTTPException(409, "This checkout request was already used")
        return {**order_view(existing), "access_token": body.access_token}

    website = await db.websites.find_one({"id": store_id, "status": "published"},
                                         {"_id": 0, "id": 1, "business.store_open": 1})
    if not website:
        raise HTTPException(404, "Shop not found or not published")
    if website.get("business", {}).get("store_open", True) is False:
        raise HTTPException(409, "This shop is currently closed and cannot accept new orders")

    ids = [item.product_id for item in body.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "Each product may appear only once")
    products = await db.products.find({"id": {"$in": ids}, "website_id": store_id,
                                       "$or": [{"available": True}, {"available": {"$exists": False}}]},
                                      {"_id": 0, "id": 1, "name": 1, "price": 1, "unit": 1,
                                       "image_url": 1, "website_id": 1}).to_list(200)
    by_id = {p["id"]: p for p in products}
    if len(by_id) != len(ids):
        raise HTTPException(422, "One or more products are unavailable")
    lines = []
    subtotal_paise = 0
    for item in body.items:
        product = by_id[item.product_id]
        if product.get("price") is None:
            raise HTTPException(422, f"{product['name']} needs a price before online checkout")
        unit_paise = int((Decimal(str(product["price"])) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        line_paise = unit_paise * item.quantity
        subtotal_paise += line_paise
        lines.append({"product_id": product["id"], "name": product["name"], "unit_price_paise": unit_paise,
                      "quantity": item.quantity, "line_total_paise": line_paise, "unit": product.get("unit"),
                      "image_url": product.get("image_url")})
    shipping_paise = 0
    now = datetime.now(timezone.utc)
    deadline_seconds = response_deadline_seconds()
    delivery_customer = body.customer.model_dump()
    delivery_customer["email"] = customer["email"]
    order = {"id": f"v2s_{uuid.uuid4().hex}", "idempotency_key": body.idempotency_key,
             "access_token_hash": token_hash(body.access_token), "customer_id": customer["id"],
             "store_id": store_id, "website_id": store_id, "customer": delivery_customer,
             "items": lines, "subtotal": subtotal_paise,
             "shipping": shipping_paise, "total": subtotal_paise + shipping_paise, "currency": "INR",
             "payment_method": body.payment_method, "payment_status": "pending", "seller_status": "new",
             "status": "pending",
             "response_deadline": now + timedelta(seconds=deadline_seconds),
             "razorpay_order_id": None, "razorpay_payment_id": None, "created_at": now, "updated_at": now}
    try:
        await db.orders.insert_one(order.copy())
    except DuplicateKeyError:
        existing = await db.orders.find_one({"store_id": store_id, "customer_id": customer["id"],
                                             "idempotency_key": body.idempotency_key}, {"_id": 0})
        if not existing or not hmac.compare_digest(existing["access_token_hash"], token_hash(body.access_token)):
            raise HTTPException(409, "This checkout request was already used")
        order = existing
    else:
        tasks.add_task(send_order_email, order.copy(), "created")
    return {**order_view(order), "access_token": body.access_token}


@router.post("/orders/{order_id}/access")
async def retrieve_order(order_id: str, body: OrderAccessIn, customer: dict = Depends(current_customer)):
    await expire_stale_orders_once()
    order = await db.orders.find_one({"id": order_id, "store_id": customer["store_id"],
                                      "customer_id": customer["id"],
                                      "access_token_hash": token_hash(body.access_token)}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    return order_view(order)
