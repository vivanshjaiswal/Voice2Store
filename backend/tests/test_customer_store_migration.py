"""Safe, repeatable migration from global customer IDs to store-scoped identities."""
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from services.customer_store_migration import migrate_customer_store_scope


def value_at(document, path):
    value = document
    for part in path.split("."):
        if not isinstance(value, dict) or part not in value:
            return None
        value = value[part]
    return value


def matches(document, query):
    for key, expected in (query or {}).items():
        if key == "$or":
            if not any(matches(document, part) for part in expected):
                return False
            continue
        actual = value_at(document, key)
        if isinstance(expected, dict):
            if "$exists" in expected and ((actual is not None) is not expected["$exists"]):
                return False
            if "$ne" in expected and actual == expected["$ne"]:
                return False
        elif actual != expected:
            return False
    return True


class Cursor:
    def __init__(self, docs):
        self.docs = list(docs)

    def sort(self, key, direction):
        self.docs.sort(key=lambda row: value_at(row, key) or datetime.min.replace(tzinfo=timezone.utc), reverse=direction < 0)
        return self

    def limit(self, amount):
        self.docs = self.docs[:amount]
        return self

    async def to_list(self, length):
        return [row.copy() for row in self.docs[:length]]


class Collection:
    def __init__(self, docs=()):
        self.docs = [row.copy() for row in docs]
        self.indexes = {"email_1": {}}
        self.dropped = []
        self.created = []

    def find(self, query=None, *_args):
        return Cursor(row for row in self.docs if matches(row, query or {}))

    async def find_one(self, query, *_args):
        row = next((row for row in self.docs if matches(row, query)), None)
        return row.copy() if row else None

    async def insert_one(self, row):
        self.docs.append(row.copy())
        return SimpleNamespace(inserted_id=row.get("id"))

    async def update_one(self, query, update):
        for row in self.docs:
            if matches(row, query):
                row.update(update.get("$set", {}))
                for key, amount in update.get("$inc", {}).items():
                    row[key] = row.get(key, 0) + amount
                return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    async def update_many(self, query, update):
        changed = 0
        for row in self.docs:
            if matches(row, query):
                row.update(update.get("$set", {}))
                changed += 1
        return SimpleNamespace(matched_count=changed, modified_count=changed)

    async def index_information(self):
        return self.indexes.copy()

    async def drop_index(self, name):
        self.dropped.append(name)
        self.indexes.pop(name, None)

    async def create_index(self, keys, **kwargs):
        self.created.append((keys, kwargs))
        self.indexes[kwargs["name"]] = {"key": keys, **kwargs}
        return kwargs["name"]


@pytest.mark.asyncio
async def test_migration_preserves_legacy_rows_and_scopes_multi_store_order_history():
    old_created = datetime(2025, 1, 1, tzinfo=timezone.utc)
    customers = Collection([
        {"id": "legacy-buyer", "email": "buyer@example.test", "name": "Buyer", "password_hash": "legacy-hash",
         "session_version": 0, "created_at": old_created},
        {"id": "unlinked-buyer", "email": "unlinked@example.test", "name": "Unlinked", "password_hash": "other-hash"},
    ])
    orders = Collection([
        {"id": "order-a", "website_id": "store-a", "customer_id": "legacy-buyer", "created_at": old_created},
        {"id": "order-b", "website_id": "store-b", "customer_id": "legacy-buyer", "created_at": datetime(2025, 2, 1, tzinfo=timezone.utc)},
    ])
    database = SimpleNamespace(customers=customers, orders=orders)

    await migrate_customer_store_scope(database)

    original = await customers.find_one({"id": "legacy-buyer"})
    shop_b = await customers.find_one({"store_id": "store-b", "email": "buyer@example.test"})
    unlinked = await customers.find_one({"id": "unlinked-buyer"})
    assert original["store_id"] == "store-a" and original["password_hash"] == "legacy-hash"
    assert original["session_version"] == 1 and original["store_scope_migration_done"] is True
    assert shop_b and shop_b["id"] != original["id"]
    assert shop_b["password_hash"] is None and shop_b["store_scope_needs_registration"] is True
    assert unlinked and unlinked["password_hash"] == "other-hash" and "store_id" not in unlinked
    assert unlinked["store_scope_needs_registration"] is True
    assert len(orders.docs) == 2
    assert {(row["id"], row["store_id"]) for row in orders.docs} == {("order-a", "store-a"), ("order-b", "store-b")}
    assert next(row for row in orders.docs if row["id"] == "order-a")["customer_id"] == original["id"]
    assert next(row for row in orders.docs if row["id"] == "order-b")["customer_id"] == shop_b["id"]
    assert customers.dropped == ["email_1"]
    assert customers.created[0][1]["name"] == "store_email"
    assert customers.created[0][1]["unique"] is True

    # A second startup pass changes neither account nor order assignments.
    customer_snapshot = [row.copy() for row in customers.docs]
    order_snapshot = [row.copy() for row in orders.docs]
    await migrate_customer_store_scope(database)
    assert customers.docs == customer_snapshot
    assert orders.docs == order_snapshot
