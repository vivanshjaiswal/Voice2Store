"""Idempotently scope legacy global customer accounts and orders to their stores."""
import uuid

from pymongo import ASCENDING


async def migrate_customer_store_scope(database) -> None:
    """Backfill store ownership without deleting any existing account or order.

    Old global customer accounts with orders in multiple stores keep their password in
    the oldest store. Other stores get independent accounts that must be registered or
    reset before login. Their order history is reassigned to those scoped identities.
    """
    # Old order documents used website_id for the store. Keep it for compatibility,
    # while adding the canonical store_id used by all private order queries.
    while True:
        orders = await database.orders.find(
            {"store_id": {"$exists": False}, "website_id": {"$exists": True},
             "store_scope_migration_error": {"$exists": False}},
            {"_id": 0, "id": 1, "website_id": 1},
        ).limit(500).to_list(500)
        if not orders:
            break
        for order in orders:
            if not isinstance(order.get("website_id"), str) or not order["website_id"]:
                await database.orders.update_one(
                    {"id": order["id"], "store_id": {"$exists": False}},
                    {"$set": {"store_scope_migration_error": "missing_website_id"}},
                )
                continue
            await database.orders.update_one(
                {"id": order["id"], "store_id": {"$exists": False}},
                {"$set": {"store_id": order["website_id"]}},
            )

    # Replace the old global email uniqueness rule. The partial index excludes
    # preserved, unassigned legacy profiles until a customer claims one in a shop.
    index_info = await database.customers.index_information()
    if "email_1" in index_info:
        await database.customers.drop_index("email_1")
    await database.customers.create_index(
        [("store_id", ASCENDING), ("email", ASCENDING)],
        name="store_email", unique=True,
        partialFilterExpression={"store_id": {"$type": "string"}, "email": {"$type": "string"}},
    )

    # New application-created customer rows set this marker. Process old rows in
    # batches, marking only after all their store copies and order links are safe.
    while True:
        legacy_customers = await database.customers.find(
            {"store_scope_migration_done": {"$ne": True}}, {"_id": 0}
        ).limit(100).to_list(100)
        if not legacy_customers:
            break
        for customer in legacy_customers:
            customer_id = customer["id"]
            linked_orders = await database.orders.find(
                {"customer_id": customer_id},
                {"_id": 0, "id": 1, "store_id": 1, "website_id": 1, "created_at": 1},
            ).sort("created_at", ASCENDING).to_list(10000)
            stores = []
            for order in linked_orders:
                store_id = order.get("store_id") or order.get("website_id")
                if isinstance(store_id, str) and store_id and store_id not in stores:
                    stores.append(store_id)

            if not stores:
                # Do not guess which shop owns an account with no associated orders.
                # Registration in a chosen shop can safely claim this preserved row.
                await database.customers.update_one(
                    {"id": customer_id, "store_scope_migration_done": {"$ne": True}},
                    {"$set": {"store_scope_migration_done": True, "store_scope_needs_registration": True},
                     "$inc": {"session_version": 1}},
                )
                continue

            # Oldest associated shop retains the legacy password. This guarantees the
            # old credential does not silently authenticate in every shop.
            primary_store = customer.get("store_id") if customer.get("store_id") in stores else stores[0]
            await database.customers.update_one(
                {"id": customer_id},
                {"$set": {"store_id": primary_store}, "$inc": {"session_version": 1}},
            )

            for store_id in stores:
                if store_id == primary_store:
                    target_customer_id = customer_id
                else:
                    scoped = await database.customers.find_one(
                        {"store_id": store_id, "email": customer["email"]}, {"_id": 0, "id": 1}
                    )
                    if scoped:
                        target_customer_id = scoped["id"]
                    else:
                        target_customer_id = str(uuid.uuid4())
                        clone = {
                            "id": target_customer_id,
                            "store_id": store_id,
                            "email": customer["email"],
                            "name": customer.get("name", "Customer"),
                            "mobile": customer.get("mobile"),
                            "password_hash": None,
                            "session_version": 0,
                            "store_scope_migration_done": True,
                            "store_scope_needs_registration": True,
                            "legacy_source_id": customer_id,
                            "created_at": customer.get("created_at"),
                        }
                        try:
                            await database.customers.insert_one(clone)
                        except Exception as exc:
                            if exc.__class__.__name__ != "DuplicateKeyError":
                                raise
                            scoped = await database.customers.find_one(
                                {"store_id": store_id, "email": customer["email"]}, {"_id": 0, "id": 1}
                            )
                            if not scoped:
                                raise
                            target_customer_id = scoped["id"]

                await database.orders.update_many(
                    {"customer_id": customer_id, "store_id": store_id},
                    {"$set": {"customer_id": target_customer_id}},
                )

            await database.customers.update_one(
                {"id": customer_id}, {"$set": {"store_scope_migration_done": True}},
            )
