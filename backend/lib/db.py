"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "users": [IndexModel([("id", ASCENDING)], name="id", unique=True),
              IndexModel([("email", ASCENDING)], name="email", unique=True)],
    "customers": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                  IndexModel([("store_id", ASCENDING), ("email", ASCENDING)], name="store_email", unique=True,
                             partialFilterExpression={"store_id": {"$type": "string"}, "email": {"$type": "string"}})],
    "websites": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("owner_id", ASCENDING), ("updated_at", DESCENDING)], name="owner_updated"),
                 IndexModel([("slug", ASCENDING)], name="slug", unique=True,
                            partialFilterExpression={"slug": {"$type": "string"}}),
                 IndexModel([("status", ASCENDING)], name="status")],
    "products": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("website_id", ASCENDING), ("display_order", ASCENDING)], name="website_order"),
                 IndexModel([("owner_id", ASCENDING)], name="owner")],
    "generation_sessions": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                            IndexModel([("owner_id", ASCENDING)], name="owner")],
    "files": [IndexModel([("storage_path", ASCENDING)], name="storage_path")],
    "orders": [IndexModel([("id", ASCENDING)], name="id", unique=True),
               IndexModel([("idempotency_key", ASCENDING)], name="idempotency_key", unique=True),
               IndexModel([("website_id", ASCENDING), ("created_at", DESCENDING)], name="website_created"),
               IndexModel([("website_id", ASCENDING), ("seller_status", ASCENDING), ("created_at", DESCENDING)], name="seller_orders"),
               IndexModel([("customer.mobile", ASCENDING), ("created_at", DESCENDING)], name="customer_orders"),
               IndexModel([("store_id", ASCENDING), ("customer_id", ASCENDING), ("created_at", DESCENDING)], name="store_customer_created"),
               IndexModel([("seller_status", ASCENDING), ("response_deadline", ASCENDING)], name="seller_deadline"),
               IndexModel([("razorpay_order_id", ASCENDING)], name="razorpay_order", sparse=True)],
    "payment_events": [IndexModel([("event_id", ASCENDING)], name="event_id", unique=True)],
}


async def ensure_indexes() -> None:
    from services.customer_store_migration import migrate_customer_store_scope

    await migrate_customer_store_scope(db)
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
