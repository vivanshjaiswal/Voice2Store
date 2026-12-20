"""Store-scoped customer identity, profile and order history."""
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from lib.db import db
from lib.security import (create_customer_token, current_customer, customer_cookie_name,
                          hash_password, rate_limit, resolve_customer_store, verify_password)
from models.schemas import (CustomerLoginIn, CustomerOut, CustomerProfileUpdate, CustomerRecoveryEmail,
                            CustomerRegisterIn, CustomerResetPassword, CustomerSessionOut)
from routers.orders import expire_stale_orders_once
from services import customer_recovery

router = APIRouter(prefix="/customers", tags=["customers"])


def _cookie(request: Request, response: Response, customer: dict, store_id: str) -> None:
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.set_cookie(customer_cookie_name(store_id), create_customer_token(
        customer["id"], store_id, customer.get("session_version", 0)),
        httponly=True, secure=secure, samesite="none" if secure else "lax",
        max_age=7 * 86400, path="/")


def _public(customer: dict, store: dict | None = None) -> CustomerOut:
    store = store or customer.get("_store", {})
    return CustomerOut(id=customer["id"], store_id=customer["store_id"],
                       store_name=store.get("business", {}).get("name", "Shop"),
                       name=customer["name"], email=customer["email"],
                       mobile=customer.get("mobile"), created_at=customer["created_at"])


async def _activate_existing(customer: dict, store: dict, name: str, password: str, mobile: str | None = None):
    """Claim a migrated placeholder or an unassigned legacy profile in this store."""
    query = {"id": customer["id"], "email": customer["email"]}
    if customer.get("store_id") is None:
        query["$or"] = [{"store_id": {"$exists": False}}, {"store_id": None}]
    else:
        query["store_id"] = store["id"]
        query["store_scope_needs_registration"] = True
    result = await db.customers.update_one(
        query,
        {"$set": {"store_id": store["id"], "name": name, "password_hash": password,
                  "mobile": mobile, "store_scope_migration_done": True},
         "$unset": {"store_scope_needs_registration": "", "password_reset": "", "reset_sent_at": ""},
         "$inc": {"session_version": 1}},
    )
    if not result.matched_count:
        return None
    return await db.customers.find_one({"id": customer["id"], "store_id": store["id"]}, {"_id": 0})


@router.post("/register", response_model=CustomerOut, status_code=201,
             dependencies=[rate_limit("customer-auth", 15, 60)])
async def register(body: CustomerRegisterIn, request: Request, response: Response):
    store = await resolve_customer_store(body.store_slug, published_only=True)
    email = str(body.email).lower()
    password_hash = await run_in_threadpool(hash_password, body.password)
    customer = await db.customers.find_one({"store_id": store["id"], "email": email}, {"_id": 0})

    if customer:
        if not customer.get("store_scope_needs_registration"):
            raise HTTPException(409, "An account with this email already exists for this shop")
        customer = await _activate_existing(customer, store, body.name.strip(), password_hash)
        if not customer:
            raise HTTPException(409, "This shop account changed. Please try again")
    else:
        # Old accounts without orders cannot be assigned to a shop by inference.
        # Claim one only when a customer explicitly registers in this store.
        # Mongo equality to null matches both old missing fields and explicit nulls.
        legacy = await db.customers.find_one({"email": email, "store_id": None}, {"_id": 0})
        if legacy:
            customer = await _activate_existing(legacy, store, body.name.strip(), password_hash)

        if not customer:
            customer = {"id": str(uuid.uuid4()), "store_id": store["id"], "name": body.name.strip(),
                        "email": email, "password_hash": password_hash, "mobile": None,
                        "session_version": 0, "store_scope_migration_done": True,
                        "created_at": datetime.now(timezone.utc)}
            try:
                await db.customers.insert_one(customer.copy())
            except DuplicateKeyError:
                existing = await db.customers.find_one({"store_id": store["id"], "email": email}, {"_id": 0})
                if not existing or not existing.get("store_scope_needs_registration"):
                    raise HTTPException(409, "An account with this email already exists for this shop")
                customer = await _activate_existing(existing, store, body.name.strip(), password_hash)
                if not customer:
                    raise HTTPException(409, "This shop account changed. Please try again")

    _cookie(request, response, customer, store["id"])
    return _public(customer, store)


@router.post("/login", response_model=CustomerOut, dependencies=[rate_limit("customer-auth", 15, 60)])
async def login(body: CustomerLoginIn, request: Request, response: Response):
    store = await resolve_customer_store(body.store_slug)
    customer = await db.customers.find_one({"store_id": store["id"], "email": str(body.email).lower()}, {"_id": 0})
    if (not customer or customer.get("store_scope_needs_registration") or
            not isinstance(customer.get("password_hash"), str) or
            not verify_password(body.password, customer["password_hash"])):
        raise HTTPException(401, "Incorrect email or password for this shop")
    _cookie(request, response, customer, store["id"])
    return _public(customer, store)


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response, store_slug: str = Query(..., min_length=1, max_length=100)):
    store = await resolve_customer_store(store_slug)
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.delete_cookie(customer_cookie_name(store["id"]), path="/", secure=secure, httponly=True,
                           samesite="none" if secure else "lax")
    response.status_code = 204
    return response


@router.get("/session", response_model=CustomerSessionOut)
async def session(request: Request, store_slug: str = Query(..., min_length=1, max_length=100)):
    store = await resolve_customer_store(store_slug)
    try:
        customer = await current_customer(request, store_slug)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return CustomerSessionOut(customer=None, store_id=store["id"],
                                  store_name=store.get("business", {}).get("name", "Shop"))
    return CustomerSessionOut(customer=_public(customer, store), store_id=store["id"],
                              store_name=store.get("business", {}).get("name", "Shop"))


@router.get("/me", response_model=CustomerOut)
async def me(customer: dict = Depends(current_customer)):
    return _public(customer)


@router.patch("/me", response_model=CustomerOut)
async def update_me(body: CustomerProfileUpdate, customer: dict = Depends(current_customer)):
    values = {"name": body.name.strip(), "mobile": body.mobile}
    await db.customers.update_one({"id": customer["id"], "store_id": customer["store_id"]}, {"$set": values})
    return _public({**customer, **values})


@router.post("/forgot-password", status_code=202, dependencies=[rate_limit("customer-forgot", 8, 600)])
async def forgot_password(body: CustomerRecoveryEmail, tasks: BackgroundTasks):
    store = await resolve_customer_store(body.store_slug)
    tasks.add_task(customer_recovery.issue, str(body.email).lower(), store["id"], store["slug"])
    return {"message": "If an account exists for this email in this shop, a reset link will be sent when eligible."}


@router.post("/reset-password", status_code=204, dependencies=[rate_limit("customer-reset", 12, 600)])
async def reset_password(body: CustomerResetPassword):
    store = await resolve_customer_store(body.store_slug)
    await customer_recovery.reset(body.token, store["id"], body.password)
    return Response(status_code=204)


@router.get("/me/orders")
async def my_orders(customer: dict = Depends(current_customer)):
    await expire_stale_orders_once()
    query = {"store_id": customer["store_id"], "customer_id": customer["id"]}
    orders = await db.orders.find(query, {"_id": 0, "access_token_hash": 0,
                                          "idempotency_key": 0}).sort("created_at", -1).to_list(500)
    return {"orders": [_customer_order_view(o, customer.get("_store", {})) for o in orders]}


@router.get("/me/orders/{order_id}")
async def my_order(order_id: str, customer: dict = Depends(current_customer)):
    await expire_stale_orders_once()
    order = await db.orders.find_one({"id": order_id, "store_id": customer["store_id"],
                                      "customer_id": customer["id"]},
                                     {"_id": 0, "access_token_hash": 0, "idempotency_key": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    return _customer_order_view(order, customer.get("_store", {}))


def _customer_order_view(order: dict, store: dict) -> dict:
    store_name = store.get("business", {}).get("name", "Store")
    store_slug = store.get("slug") if store.get("status") == "published" else None
    return {"order_id": order["id"], "store_id": order.get("store_id", order.get("website_id")),
            "website_id": order.get("website_id", order.get("store_id")),
            "store_name": store_name, "store_slug": store_slug, "created_at": order["created_at"],
            "customer": order["customer"], "items": order["items"], "subtotal": order["subtotal"],
            "shipping": order.get("shipping", 0), "total": order["total"], "currency": order.get("currency", "INR"),
            "payment_method": order["payment_method"], "payment_status": order["payment_status"],
            "status": order.get("status", "pending"), "seller_status": order.get("seller_status", "new"),
            "response_deadline": order.get("response_deadline")}
