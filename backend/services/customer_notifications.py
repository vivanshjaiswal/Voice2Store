"""Best-effort customer email updates. Delivery never changes order/payment state."""
import logging
from email.message import EmailMessage

from starlette.concurrency import run_in_threadpool

from services.email_delivery import configured, send as deliver_email

logger = logging.getLogger(__name__)

MESSAGES = {
    "created": ("We received your order", "Your order was saved and is waiting for the shop to respond."),
    "paid": ("Payment confirmed", "The payment provider confirmed payment for your order."),
    "rejected": ("The shop could not accept your order", "Please contact the shop if you need more information."),
    "expired": ("The shop did not respond in time", "Your order expired before the shop responded. Contact the shop if you already paid."),
    "refund_review": ("Your order needs payment review", "The shop did not respond before the deadline. Your captured payment is being reviewed; no refund has been issued yet."),
    "accepted": ("Your order was accepted", "The shop has accepted your order."),
    "processing": ("Your order is being prepared", "The shop has started preparing your order."),
    "shipped": ("Your order was shipped", "The shop marked your order as shipped."),
    "ready": ("Your order is ready", "The shop marked your order ready for pickup."),
    "delivered": ("Your order was delivered", "The shop marked your order as delivered."),
    "cancelled": ("Your order was cancelled", "Contact the shop if you need more information."),
}


async def send_order_email(order: dict, event: str) -> None:
    email = (order.get("customer") or {}).get("email")
    if not email or event not in MESSAGES or not configured():
        return
    subject, text = MESSAGES[event]
    total = order.get("total")
    if total is not None:
        text += f"\n\nOrder: {order.get('id', 'unknown')}\nTotal: ₹{total / 100:.2f} INR"
    message = EmailMessage()
    message["To"] = email
    message["Subject"] = f"{subject} · Voice2Store"
    message.set_content(text + "\n\nThis is an automatic update from Voice2Store.")
    try:
        await run_in_threadpool(deliver_email, message)
    except Exception as exc:
        logger.error("Order email delivery failed for order %s (%s)", order.get("id", "unknown"), type(exc).__name__)
