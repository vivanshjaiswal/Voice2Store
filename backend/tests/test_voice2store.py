"""Voice2Store backend tests: auth, tenant isolation, publishing, validation, and the AI pipeline guards.

Integration tests hit the live server (see conftest.py). Websites are seeded straight into Mongo with the
same builder the API uses, so these tests are deterministic and spend no AI credits. Unit tests at the
bottom exercise the validation layer, the mock provider and the live->mock fallback directly.
"""

import os
import uuid
from pathlib import Path

import httpx
import pytest
from dotenv import load_dotenv
from pymongo import MongoClient

# Same MONGO_URL / DB_NAME as the running server (env vars set in the shell still win).
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from tests.conftest import API_URL
from services import ai_provider, website_service as ws
from services.mock_ai import MockProvider

_mongo = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
_db = _mongo[os.environ.get("DB_NAME", "app")]


def new_owner(name="Test Owner") -> tuple[httpx.Client, dict]:
    c = httpx.Client(base_url=API_URL, timeout=30.0)
    email = f"t_{uuid.uuid4().hex[:10]}@test.com"
    r = c.post("/auth/register", json={"name": name, "email": email, "password": "Passw0rd1"})
    assert r.status_code == 201, r.text
    return c, r.json()


def seed_site(owner_id: str, name="Test Shop", category="grocery") -> dict:
    info = {"name": name, "category": category, "phone": "9876543210", "whatsapp": "9876543210",
            "products": [{"name": "Atta", "price": 250.0, "category": "Staples"}], "holidays": [], "language": "en"}
    site = ws.build_website(owner_id, info, {"hero_heading": name, "about": "About text"}, "mock")
    _db.websites.insert_one(site.copy())
    return site


# ---------------- auth ----------------
def test_register_login_me_logout():
    c, user = new_owner()
    assert "password_hash" not in user
    assert c.get("/auth/me").json()["id"] == user["id"]
    assert c.get("/auth/session").json()["user"]["email"] == user["email"]
    assert c.post("/auth/logout").status_code == 204
    c.cookies.clear()
    assert c.get("/auth/me").status_code == 401
    assert c.get("/auth/session").json()["user"] is None
    r = c.post("/auth/login", json={"email": user["email"], "password": "Passw0rd1"})
    assert r.status_code == 200 and r.json()["id"] == user["id"]


def test_register_validation_and_duplicates(client):
    assert client.post("/auth/register", json={"name": "A", "email": "bad", "password": "short"}).status_code == 422
    assert client.post("/auth/register", json={"name": "Abc", "email": "x@y.com", "password": "lettersonly"}).status_code == 422
    c, user = new_owner()
    dup = client.post("/auth/register", json={"name": "Dup", "email": user["email"], "password": "Passw0rd1"})
    assert dup.status_code == 409


def test_wrong_password(client):
    _, user = new_owner()
    assert client.post("/auth/login", json={"email": user["email"], "password": "Wrong1234"}).status_code == 401


def test_protected_routes_need_auth(client):
    for path in ("/websites", "/builder/sessions/x", "/websites/x/products"):
        assert client.get(path).status_code == 401


# ---------------- websites, tenant isolation ----------------
def test_tenant_isolation():
    a, ua = new_owner("Owner A")
    b, _ = new_owner("Owner B")
    site = seed_site(ua["id"])
    assert a.get(f"/websites/{site['id']}").status_code == 200
    assert b.get(f"/websites/{site['id']}").status_code == 404
    assert b.patch(f"/websites/{site['id']}", json={"seo": {"title": "x", "description": "y"}}).status_code == 404
    assert b.delete(f"/websites/{site['id']}").status_code == 404
    assert b.post(f"/websites/{site['id']}/publish", json={"slug": f"hijack-{uuid.uuid4().hex[:6]}"}).status_code == 404
    assert b.post(f"/websites/{site['id']}/products", json={"name": "Evil"}).status_code == 404
    assert all(s["id"] != site["id"] for s in b.get("/websites").json())
    # products of A cannot be edited by B
    p = a.post(f"/websites/{site['id']}/products", json={"name": "Rice", "price": 99}).json()
    assert b.patch(f"/products/{p['id']}", json={"price": 1}).status_code == 404
    assert b.delete(f"/products/{p['id']}").status_code == 404


def test_edit_website_validation():
    c, u = new_owner()
    site = seed_site(u["id"])
    biz = {**site["business"], "phone": "12345"}
    assert c.patch(f"/websites/{site['id']}", json={"business": biz}).status_code == 422
    assert c.patch(f"/websites/{site['id']}", json={"theme": {"primary_color": "red", "accent_color": "#000000"}}).status_code == 422
    assert c.patch(f"/websites/{site['id']}", json={"hours": {"open": "25:00", "close": "21:00", "holidays": []}}).status_code == 422
    ok = c.patch(f"/websites/{site['id']}", json={
        "business": {**site["business"], "name": "<b>New</b> Name<script>x</script>", "phone": "+91 98765 43210"},
        "hours": {"open": "09:00", "close": "21:00", "holidays": ["Sunday"]},
    })
    assert ok.status_code == 200
    body = ok.json()
    assert "<" not in body["business"]["name"] and body["business"]["phone"] == "9876543210"
    assert body["hours"]["holidays"] == ["sunday"]


def test_product_crud_and_image_url_validation():
    c, u = new_owner()
    site = seed_site(u["id"])
    r = c.post(f"/websites/{site['id']}/products", json={"name": "Dal", "price": 160, "category": "Dal"})
    assert r.status_code == 201
    pid = r.json()["id"]
    assert c.patch(f"/products/{pid}", json={"available": False}).json()["available"] is False
    assert c.post(f"/websites/{site['id']}/products", json={"name": "X", "image_url": "javascript:alert(1)"}).status_code == 422
    assert c.post(f"/websites/{site['id']}/products", json={"name": "X", "price": -5}).status_code == 422
    assert c.delete(f"/products/{pid}").status_code == 204
    assert all(p["id"] != pid for p in c.get(f"/websites/{site['id']}/products").json())


def test_upload_rejects_non_images():
    c, _ = new_owner()
    r = c.post("/uploads/image", files={"file": ("x.png", b"not really a png", "image/png")})
    assert r.status_code == 415
    r = c.post("/uploads/image", files={"file": ("x.txt", b"hello", "text/plain")})
    assert r.status_code == 415


# ---------------- publishing ----------------
def test_publish_unpublish_public_access_and_slug_uniqueness(client):
    a, ua = new_owner()
    b, ub = new_owner()
    site_a, site_b = seed_site(ua["id"], "Shop A"), seed_site(ub["id"], "Shop B")
    slug = f"shop-{uuid.uuid4().hex[:8]}"

    assert client.get(f"/public/sites/{slug}").status_code == 404  # nothing published yet
    assert a.get(f"/slugs/check?slug={slug}").json()["available"] is True
    assert a.post(f"/websites/{site_a['id']}/publish", json={"slug": "Bad Slug!"}).status_code == 422
    assert a.post(f"/websites/{site_a['id']}/publish", json={"slug": "admin"}).status_code == 422

    pub = a.post(f"/websites/{site_a['id']}/publish", json={"slug": slug})
    assert pub.status_code == 200 and pub.json()["status"] == "published"
    assert b.post(f"/websites/{site_b['id']}/publish", json={"slug": slug}).status_code == 409
    assert b.get(f"/slugs/check?slug={slug}").json()["available"] is False

    public = client.get(f"/public/sites/{slug}")  # no auth
    assert public.status_code == 200
    data = public.json()
    assert data["website"]["business"]["name"] == "Shop A"
    assert "owner_id" not in data["website"] and all("owner_id" not in p for p in data["products"])

    # owner edits are reflected publicly
    a.patch(f"/websites/{site_a['id']}", json={"seo": {"title": "Updated title", "description": "d"}})
    assert client.get(f"/public/sites/{slug}").json()["website"]["seo"]["title"] == "Updated title"

    # draft privacy after unpublish
    assert a.post(f"/websites/{site_a['id']}/unpublish").json()["status"] == "draft"
    assert client.get(f"/public/sites/{slug}").status_code == 404
    assert slug not in client.get("/public/sitemap.xml").text


def test_completeness_score():
    c, u = new_owner()
    site = seed_site(u["id"])
    r = c.get(f"/websites/{site['id']}/completeness").json()
    keys = {i["key"]: i["complete"] for i in r["items"]}
    assert keys["phone"] and not keys["address"] and not keys["products"]  # 0 products in DB (seeded site only)
    assert 0 < r["score"] < 100


# ---------------- builder session rules (no AI needed) ----------------
def test_builder_generate_requires_required_fields_and_skip_rules():
    c, _ = new_owner()
    s = c.post("/builder/sessions").json()
    assert s["status"] == "interviewing"
    assert c.post(f"/builder/sessions/{s['id']}/generate").status_code == 400
    assert c.post(f"/builder/sessions/{s['id']}/skip").status_code == 400  # no question asked yet
    other, _ = new_owner()
    assert other.get(f"/builder/sessions/{s['id']}").status_code == 404


# ---------------- unit: validation & anti-hallucination ----------------
def test_merge_drops_ungrounded_phone_and_price():
    answered: list[str] = []
    out = ws.merge_extracted({"products": [], "holidays": []}, {
        "name": "Sweet <b>Corner</b>", "phone": "9999999999", "category": "bakery",
        "products": [{"name": "Cake", "price": 999}, {"name": "Cookies", "price": 120}],
    }, "Sweet Corner bakery, cookies 120 rupees, phone 9876543210", answered)
    assert out["name"] == "Sweet Corner"
    assert out.get("phone") is None  # model invented a number not in user text
    prices = {p["name"]: p["price"] for p in out["products"]}
    assert prices == {"Cake": None, "Cookies": 120.0}


def test_sanitize_changes_whitelist():
    site = ws.build_website("o", {"name": "S", "category": "grocery"}, {}, "mock")
    out = ws.sanitize_changes({
        "theme.primary_color": "#15803D", "theme.accent_color": "not-a-color", "owner_id": "hacker",
        "sections.offers.visible": True, "sections.bogus.visible": True, "content.about": "<script>x</script>Hi",
        "template": "spaceship",
    }, site)
    assert out == {"theme.primary_color": "#15803D", "sections.offers.visible": True, "content.about": "xHi"}


async def test_mock_provider_hinglish_extraction():
    text = ("Hello, meri shop ka naam Sharma Electronics hai. Main mobiles, laptops aur mobile accessories sell karta hoon. "
            "Meri shop subah 10 baje khulti hai aur raat 9 baje band hoti hai. Mera phone number 9876543210 hai.")
    r = await MockProvider().interview_turn({}, ["name"], None, [], text)
    ex = r["extracted"]
    assert ex["name"] == "Sharma Electronics" and ex["category"] == "electronics"
    assert ex["phone"] == "9876543210" and ex["hours_open"] == "10:00" and ex["hours_close"] == "21:00"
    assert [p["name"] for p in ex["products"]] == ["Mobiles", "Laptops", "Mobile accessories"]
    assert ex["language"] == "hinglish"


async def test_ai_failure_falls_back_to_labelled_mock(monkeypatch):
    async def boom(*a, **k):
        raise RuntimeError("provider down")
    monkeypatch.setenv("AI_MODE", "live")
    monkeypatch.setattr(ai_provider.LIVE, "assistant", boom)
    site = ws.build_website("o", {"name": "S", "category": "grocery"}, {}, "mock")
    result, mode, notice = await ai_provider.run_ai("assistant", "change the theme to green", site)
    assert mode == "mock" and notice and result["changes"]["theme.primary_color"] == "#15803D"


async def test_missing_api_key_falls_back(monkeypatch):
    monkeypatch.setenv("AI_MODE", "live")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    assert ai_provider.ai_mode() == "mock"
    result, mode, _ = await ai_provider.run_ai("generate_content", {"name": "Shop", "products": []}, "grocery")
    assert mode == "mock" and result["hero_heading"]


def test_parse_json_rejects_malformed():
    with pytest.raises(Exception):
        ai_provider._parse_json("no json here")
    assert ai_provider._parse_json('```json\n{"a": 1}\n```') == {"a": 1}


# ---------------- unit: configurable AI provider ----------------
@pytest.mark.parametrize("provider,key_env", [("openai", "OPENAI_API_KEY"), ("gemini", "GEMINI_API_KEY"), ("anthropic", "ANTHROPIC_API_KEY")])
async def test_own_provider_missing_key_falls_back_to_mock(monkeypatch, provider, key_env):
    monkeypatch.setenv("AI_MODE", "live")
    monkeypatch.setenv("AI_PROVIDER", provider)
    monkeypatch.delenv(key_env, raising=False)
    assert ai_provider.ai_mode() == "mock"
    result, mode, notice = await ai_provider.run_ai("generate_content", {"name": "Shop", "products": []}, "grocery")
    assert mode == "mock" and notice and result["hero_heading"]


async def test_own_provider_http_error_is_handled(monkeypatch):
    import httpx as _httpx

    class FakeResp:
        status_code = 401
        text = "invalid api key"

    class FakeClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): ...
        async def post(self, *a, **k): return FakeResp()

    monkeypatch.setenv("AI_MODE", "live")
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-not-real")
    monkeypatch.setattr(_httpx, "AsyncClient", FakeClient)
    assert ai_provider.ai_mode() == "live"
    with pytest.raises(ai_provider.AIError):
        await ai_provider._llm_json("sys", "prompt")
    _, mode, notice = await ai_provider.run_ai("generate_content", {"name": "Shop", "products": []}, "grocery")
    assert mode == "mock" and notice


def test_unknown_provider_is_rejected(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "nope")
    monkeypatch.setenv("AI_MODE", "live")
    assert ai_provider.ai_mode() == "mock"


# ---------------- unit: configurable storage ----------------
def test_local_storage_roundtrip_and_traversal_block(monkeypatch, tmp_path):
    from services import storage
    monkeypatch.setenv("STORAGE_PROVIDER", "local")
    monkeypatch.setenv("LOCAL_UPLOAD_DIR", str(tmp_path))
    assert storage.is_configured()
    res = storage.put_object("voice2store/products/u1/a.png", b"\x89PNGdata", "image/png")
    assert res == {"path": "voice2store/products/u1/a.png", "size": 8} and "url" not in res
    assert storage.get_object(res["path"])[0] == b"\x89PNGdata"
    with pytest.raises(RuntimeError):
        storage.put_object("../../escape.png", b"x", "image/png")


def test_cloudinary_signed_upload(monkeypatch):
    import hashlib
    from services import storage
    monkeypatch.setenv("STORAGE_PROVIDER", "cloudinary")
    for k, val in {"CLOUDINARY_CLOUD_NAME": "demo", "CLOUDINARY_API_KEY": "123", "CLOUDINARY_API_SECRET": "shh"}.items():
        monkeypatch.setenv(k, val)
    captured = {}

    class R:
        def raise_for_status(self): ...
        def json(self): return {"secure_url": "https://res.cloudinary.com/demo/image/upload/v1/x.png", "bytes": 4}

    def fake_post(url, data=None, files=None, timeout=None):
        captured.update(url=url, data=data)
        return R()

    monkeypatch.setattr(storage.requests, "post", fake_post)
    res = storage.put_object("voice2store/products/u1/x.png", b"\x89PNG", "image/png")
    d = captured["data"]
    expected = hashlib.sha1(f"public_id={d['public_id']}&timestamp={d['timestamp']}shh".encode()).hexdigest()
    assert captured["url"].endswith("/demo/image/upload") and d["signature"] == expected and "shh" not in str(d.values())
    assert res["url"].startswith("https://res.cloudinary.com/")


def test_storage_and_ai_defaults(monkeypatch):
    from services import storage
    monkeypatch.delenv("STORAGE_PROVIDER", raising=False)
    assert storage.provider() == "local"
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    assert ai_provider.ai_provider_name() == "openai"
