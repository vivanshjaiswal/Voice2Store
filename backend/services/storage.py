"""Image storage behind one small interface. Only the backend talks to storage; no secret reaches the browser.

STORAGE_PROVIDER selects the backend:
  local      files on disk under LOCAL_UPLOAD_DIR (development only: not durable on most free hosts)
  cloudinary Cloudinary signed uploads (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET)

put_object returns {"path", "size"} and, for providers with their own public CDN URL, {"url"}.
Providers without a URL (local) are served by GET /api/files/{path}.
"""

import hashlib
import os
import time
from pathlib import Path

import requests

APP_NAME = "voice2store"
PROVIDERS = ("local", "cloudinary")


def provider() -> str:
    name = (os.environ.get("STORAGE_PROVIDER") or "local").strip().lower()
    if name not in PROVIDERS:
        raise RuntimeError(f"Unknown STORAGE_PROVIDER '{name}'. Use local or cloudinary")
    return name


def is_configured() -> bool:
    try:
        name = provider()
    except RuntimeError:
        return False
    if name == "cloudinary":
        return all(os.environ.get(k) for k in ("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"))
    return True


# ---------- local disk ----------
def _local_root() -> Path:
    return Path(os.environ.get("LOCAL_UPLOAD_DIR") or Path(__file__).resolve().parent.parent / "uploads").resolve()


def _local_file(path: str) -> Path:
    root = _local_root()
    target = (root / path).resolve()
    if root not in target.parents:  # block ../ traversal
        raise RuntimeError("Invalid storage path")
    return target


def _local_put(path: str, data: bytes, content_type: str) -> dict:
    target = _local_file(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return {"path": path, "size": len(data)}


def _local_get(path: str) -> tuple[bytes, str]:
    target = _local_file(path)
    if not target.is_file():
        raise FileNotFoundError(path)
    return target.read_bytes(), "application/octet-stream"


# ---------- cloudinary ----------
def _cloudinary_put(path: str, data: bytes, content_type: str) -> dict:
    cloud = os.environ.get("CLOUDINARY_CLOUD_NAME")
    key = os.environ.get("CLOUDINARY_API_KEY")
    secret = os.environ.get("CLOUDINARY_API_SECRET")
    if not (cloud and key and secret):
        raise RuntimeError("Cloudinary is not configured")
    public_id = path.rsplit(".", 1)[0]  # Cloudinary adds the extension itself
    params = {"public_id": public_id, "timestamp": str(int(time.time()))}
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + secret
    params.update(api_key=key, signature=hashlib.sha1(to_sign.encode()).hexdigest())
    resp = requests.post(f"https://api.cloudinary.com/v1_1/{cloud}/image/upload",
                         data=params, files={"file": ("upload", data, content_type)}, timeout=120)
    resp.raise_for_status()
    body = resp.json()
    return {"path": path, "size": body.get("bytes", len(data)), "url": body["secure_url"]}


# ---------- public interface ----------
def put_object(path: str, data: bytes, content_type: str) -> dict:
    name = provider()
    if name == "local":
        return _local_put(path, data, content_type)
    return _cloudinary_put(path, data, content_type)


def get_object(path: str) -> tuple[bytes, str]:
    """Used by GET /api/files/{path}. Cloudinary images are served from their own CDN URL instead."""
    if provider() != "local":
        raise FileNotFoundError(path)
    return _local_get(path)
