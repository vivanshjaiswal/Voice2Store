"""Razorpay Standard Checkout: server-created orders, signature verification and idempotent webhooks."""
import hashlib
import hmac
import json
import logging
import os
from datetime import datetime, timezone
from starlette.concurrency import run_in_threadpool

import razorpay
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response

from lib.db import db
from lib.security import current_customer, rate_limit
from models.schemas import OrderAccessIn, RazorpayVerifyIn
from routers.orders import token_hash
from services.customer_notifications import send_order_email

router = APIRouter(prefix="/payments/razorpay", tags=["payments"])
logger = logging.getLogger(__name__)


def _client():
    key_id, secret = os.getenv("RAZORPAY_KEY_ID"), os.getenv("RAZORPAY_KEY_SECRET")
    if not key_id or not secret:
        raise HTTPException(503, "Online payments are not configured")
    if os.getenv("RAZORPAY_ENABLED", "false").lower() != "true":
        raise HTTPException(503, "Online payments are disabled until sandbox verification is complete")
    if key_id.startswith("rzp_live_") and os.getenv("RAZORPAY_LIVE_ENABLED", "false").lower() != "true":
        raise HTTPException(503, "Live payments are disabled")
    return key_id, razorpay.Client(auth=(key_id, secret))


def verify_checkout_signature(order_id: str, payment_id: str, signature: str, secret: str) -> bool:
    expected = hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(raw_body: bytes, signature: str, secret: str) -> bool:
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.post("/create-order", dependencies=[rate_limit("payment-order", 10, 60)])
async def create_razorpay_order(body: OrderAccessIn, request: Request, customer: dict = Depends(current_customer)):
    order_id = request.query_params.get("order_id", "")
    order = await db.orders.find_one({"id": order_id, "store_id": customer["store_id"],
                                      "customer_id": customer["id"], "access_token_hash": token_hash(body.access_token),
                                      "payment_method": "online"}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    if order["payment_status"] != "pending":
        raise HTTPException(409, "This order can no longer start a payment")
    key_id, client = _client()
    remote_id = order.get("razorpay_order_id")
    if not remote_id:
        try:
            created = await run_in_threadpool(
                client.order.create, {"amount": order["total"], "currency": order["currency"], "receipt": order["id"][:40],
                                     "notes": {"voice2store_order_id": order["id"]}})
        except Exception:
            logger.exception("Razorpay order creation failed for %s", order["id"])
            raise HTTPException(502, "Payment service is unavailable. Please try again")
        remote_id = created["id"]
        await db.orders.update_one({"id": order["id"], "store_id": customer["store_id"],
                                    "customer_id": customer["id"], "razorpay_order_id": None,
                                    "payment_status": "pending"},
                                   {"$set": {"razorpay_order_id": remote_id, "updated_at": datetime.now(timezone.utc)}})
        order = await db.orders.find_one({"id": order["id"], "store_id": customer["store_id"],
                                          "customer_id": customer["id"]}, {"_id": 0})
        remote_id = order.get("razorpay_order_id")
    return {"provider": "razorpay", "key_id": key_id, "order_id": remote_id,
            "amount": order["total"], "currency": order["currency"], "internal_order_id": order["id"]}


@router.post("/verify", dependencies=[rate_limit("payment-verify", 20, 60)])
async def verify_payment(body: RazorpayVerifyIn, tasks: BackgroundTasks, customer: dict = Depends(current_customer)):
    order = await db.orders.find_one({"id": body.order_id, "store_id": customer["store_id"],
                                      "customer_id": customer["id"], "access_token_hash": token_hash(body.access_token),
                                      "payment_method": "online", "razorpay_order_id": body.razorpay_order_id}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    secret = os.getenv("RAZORPAY_KEY_SECRET")
    if not secret:
        raise HTTPException(503, "Online payments are not configured")
    if not verify_checkout_signature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature, secret):
        raise HTTPException(400, "Payment verification failed")
    if order["payment_status"] == "paid" and order.get("razorpay_payment_id") == body.razorpay_payment_id:
        return {"order_id": order["id"], "status": "payment_successful", "payment_status": "paid"}
    _, client = _client()
    try:
        payment = await run_in_threadpool(
            client.payment.fetch, body.razorpay_payment_id)
    except Exception:
        logger.exception("Razorpay payment lookup failed for %s", order["id"])
        raise HTTPException(502, "Payment status is still being confirmed")
    if payment.get("order_id") != order["razorpay_order_id"] or payment.get("amount") != order["total"] or payment.get("currency") != "INR":
        raise HTTPException(400, "Payment details do not match this order")
    if payment.get("status") != "captured":
        return {"order_id": order["id"], "status": "pending", "payment_status": payment.get("status", "pending")}
    result = await _record_captured_payment(order, body.razorpay_payment_id)
    if not result.modified_count:
        fresh = await db.orders.find_one({"id": order["id"], "store_id": customer["store_id"],
                                          "customer_id": customer["id"]}, {"_id": 0})
        if fresh.get("razorpay_payment_id") != body.razorpay_payment_id:
            raise HTTPException(409, "This order has already been paid")
    tasks.add_task(send_order_email, order, "paid")
    return {"order_id": order["id"], "status": "payment_successful", "payment_status": "paid"}


@router.post("/webhook")
async def webhook(request: Request, tasks: BackgroundTasks):
    raw = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    event_id = request.headers.get("X-Razorpay-Event-Id", "")
    webhook_secret = os.getenv("RAZORPAY_WEBHOOK_SECRET")
    if not webhook_secret:
        raise HTTPException(503, "Webhook is not configured")
    if not signature or not verify_webhook_signature(raw, signature, webhook_secret):
        raise HTTPException(400, "Invalid webhook signature")
    if not event_id:
        raise HTTPException(400, "Missing webhook event ID")
    try:
        payload = json.loads(raw)
        event = payload.get("event")
        entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        remote_order = entity.get("order_id")
        if event in {"payment.captured", "payment.failed"} and remote_order:
            await db.payment_events.insert_one({"event_id": event_id, "event": event, "received_at": datetime.now(timezone.utc)})
            if event == "payment.captured":
                order = await db.orders.find_one({"razorpay_order_id": remote_order, "total": entity.get("amount"),
                                                  "currency": entity.get("currency")}, {"_id": 0})
                if order:
                    changed = await _record_captured_payment(order, entity.get("id"))
                    if changed and changed.modified_count:
                        tasks.add_task(send_order_email, order, "paid")
            else:
                order = await db.orders.find_one({"razorpay_order_id": remote_order},
                                                 {"_id": 0, "id": 1, "store_id": 1, "customer_id": 1})
                if order:
                    await db.orders.update_one({"id": order["id"], "store_id": order["store_id"],
                                                "customer_id": order["customer_id"],
                                                "payment_status": "pending"},
                                               {"$set": {"payment_status": "failed", "updated_at": datetime.now(timezone.utc)}})
        elif event in {"order.paid"}:
            entity = payload.get("payload", {}).get("order", {}).get("entity", {})
            await db.payment_events.insert_one({"event_id": event_id, "event": event, "received_at": datetime.now(timezone.utc)})
            if entity.get("id"):
                order = await db.orders.find_one({"razorpay_order_id": entity["id"], "total": entity.get("amount_paid"),
                                                  "currency": entity.get("currency")}, {"_id": 0})
                if order:
                    changed = await _record_captured_payment(order, entity.get("id"))
                    if changed and changed.modified_count:
                        tasks.add_task(send_order_email, order, "paid")
        else:
            return Response(status_code=204)
    except Exception as exc:
        if exc.__class__.__name__ == "DuplicateKeyError":
            return Response(status_code=204)
        logger.exception("Failed to process Razorpay webhook event %s", event_id)
        raise HTTPException(500, "Webhook processing failed")
    return Response(status_code=204)


async def _record_captured_payment(order: dict, payment_id: str | None):
    """Keep late captured funds visible for refund review; never claim or issue a refund."""
    now = datetime.now(timezone.utc)
    # Re-read and compare the seller state in the update filter. This closes the race where
    # expiry and a delayed captured-payment notification arrive at the same time.
    for _ in range(3):
        scope = {"id": order["id"], "store_id": order["store_id"], "customer_id": order["customer_id"]}
        current = await db.orders.find_one(scope, {"_id": 0})
        if not current or current.get("payment_status") not in {"pending", "authorized"}:
            return None
        seller_status = current.get("seller_status")
        review = seller_status == "expired"
        values = {"payment_status": "paid", "status": "refund_review" if review else "confirmed",
                  "razorpay_payment_id": payment_id, "updated_at": now}
        if review:
            values["seller_status"] = "refund_pending"
        status_filter = {"seller_status": seller_status} if seller_status is not None else {"seller_status": {"$exists": False}}
        result = await db.orders.update_one({"$and": [{**scope, "payment_status": {"$in": ["pending", "authorized"]}}, status_filter]},
                                            {"$set": values})
        if result.modified_count:
            return result
    return None
