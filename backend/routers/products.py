"""Product CRUD (owner-only) and image uploads."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.db import db
from lib.security import current_user, rate_limit
from models.schemas import Product, ProductIn, ProductUpdate, UploadOut
from routers.deps import owned_website
from services import validation as v
from services.storage import APP_NAME, get_object, put_object

router = APIRouter(tags=["products"])
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAGIC = {"jpg": [b"\xff\xd8\xff"], "png": [b"\x89PNG"], "webp": [b"RIFF"]}


def _clean(data: dict) -> dict:
    if "name" in data and data["name"] is not None:
        data["name"] = v.clean_text(data["name"], 100) or "Product"
    for k, n in (("description", 400), ("category", 50), ("unit", 30)):
        if k in data:
            data[k] = v.clean_text(data[k], n)
    if data.get("image_url"):
        try:
            data["image_url"] = v.valid_image_url(data["image_url"])
        except ValueError as e:
            raise HTTPException(422, str(e))
    return data


async def _bump(website_id: str):
    await db.websites.update_one({"id": website_id}, {"$set": {"updated_at": datetime.now(timezone.utc)}})


@router.get("/websites/{website_id}/products", response_model=list[Product])
async def list_products(website_id: str, user: dict = Depends(current_user)):
    await owned_website(website_id, user)
    return await db.products.find({"website_id": website_id, "owner_id": user["id"]}, {"_id": 0}).sort("display_order", 1).to_list(500)


@router.post("/websites/{website_id}/products", response_model=Product, status_code=201)
async def create_product(website_id: str, body: ProductIn, user: dict = Depends(current_user)):
    await owned_website(website_id, user)
    if await db.products.count_documents({"website_id": website_id}) >= 200:
        raise HTTPException(400, "A website can have at most 200 products")
    doc = {"id": str(uuid.uuid4()), "website_id": website_id, "owner_id": user["id"], **_clean(body.model_dump())}
    await db.products.insert_one(doc.copy())
    await _bump(website_id)
    return Product(**doc)


@router.patch("/products/{product_id}", response_model=Product)
async def update_product(product_id: str, body: ProductUpdate, user: dict = Depends(current_user)):
    data = _clean(body.model_dump(exclude_unset=True))
    if "name" in data and data["name"] is None:
        raise HTTPException(422, "Product name cannot be empty")
    res = await db.products.find_one_and_update({"id": product_id, "owner_id": user["id"]}, {"$set": data},
                                                projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Product not found")
    await _bump(res["website_id"])
    return Product(**res)


@router.delete("/products/{product_id}", status_code=204)
async def delete_product(product_id: str, user: dict = Depends(current_user)):
    res = await db.products.find_one_and_delete({"id": product_id, "owner_id": user["id"]})
    if not res:
        raise HTTPException(404, "Product not found")
    await _bump(res["website_id"])


@router.post("/uploads/image", response_model=UploadOut, status_code=201, dependencies=[rate_limit("upload", 30, 60)])
async def upload_image(file: UploadFile = File(...), user: dict = Depends(current_user)):
    ext = IMAGE_TYPES.get(file.content_type or "")
    if not ext:
        raise HTTPException(415, "Only JPG, PNG or WebP images are allowed")
    data = await file.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image is larger than 5 MB")
    if not any(data.startswith(m) for m in MAGIC[ext]):
        raise HTTPException(415, "File content does not look like a valid image")
    path = f"{APP_NAME}/products/{user['id']}/{uuid.uuid4()}.{ext}"
    try:
        result = await run_in_threadpool(put_object, path, data, file.content_type)
    except Exception:
        raise HTTPException(502, "Image storage is unavailable right now. Please try again shortly")
    await db.files.insert_one({"id": str(uuid.uuid4()), "owner_id": user["id"], "storage_path": result["path"],
                               "original_filename": (file.filename or "")[:200], "content_type": file.content_type,
                               "size": result.get("size", len(data)), "is_deleted": False,
                               "public_url": result.get("url"), "created_at": datetime.now(timezone.utc)})
    return UploadOut(url=result.get("url") or f"/api/files/{result['path']}", content_type=file.content_type, size=len(data))


@router.get("/files/{path:path}")
async def serve_file(path: str):
    """Product images are public by design (they appear on public storefronts); paths are unguessable UUIDs."""
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not record:
        raise HTTPException(404, "File not found")
    try:
        data, ctype = await run_in_threadpool(get_object, path)
    except Exception:
        raise HTTPException(502, "Could not load image")
    return Response(content=data, media_type=record.get("content_type") or ctype,
                    headers={"Cache-Control": "public, max-age=86400"})
