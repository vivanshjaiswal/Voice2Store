import os
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import httpx
import pytest
from motor.motor_asyncio import AsyncIOMotorClient

from lib import security
from routers import auth
from server import app
from services import email_delivery, recovery


@pytest.fixture
async def account(monkeypatch):
    mongo = AsyncIOMotorClient(os.environ["MONGO_URL"])
    database = mongo[os.environ["DB_NAME"]]
    for module in (security, auth, recovery):
        monkeypatch.setattr(module, "db", database)
    monkeypatch.setattr(security, "_hits", type(security._hits)(security._hits.default_factory))
    messages = []
    monkeypatch.setattr(recovery, "send_code", lambda email, code: messages.append((email, code)))
    email = f"reset-{uuid.uuid4().hex}@example.com"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url="http://test/api/auth/") as client:
        try:
            resp = await client.post("register", json={"email": email, "name": "Owner", "password": "Original1"})
            assert resp.status_code == 201
            yield client, email, messages, database.users
        finally:
            await database.users.delete_one({"email": email})
            mongo.close()


async def test_reset_flow(account):
    client, email, messages, users = account
    unknown = await client.post("forgot-password", json={"email": "missing-" + email})
    assert not messages
    sent = await client.post("forgot-password", json={"email": email.upper()})
    assert sent.status_code == unknown.status_code == 202
    assert sent.json() == unknown.json()
    await client.post("forgot-password", json={"email": email})
    assert len(messages) == 1
    recipient, code = messages[0]
    assert recipient == email and len(code) == 6
    record = (await users.find_one({"email": email}))["recovery"]
    assert set(record) == {"digest", "nonce", "remaining", "expires"}
    assert record["digest"] == recovery.code_digest(record["nonce"], code)
    assert 290 < (record["expires"].replace(tzinfo=timezone.utc) - datetime.now(timezone.utc)).total_seconds() <= 300
    data = {"email": email, "code": code}
    response = await client.post("verify-otp", json=data)
    assert response.status_code == 200
    assert (await client.post("verify-otp", json=data)).status_code == 400
    token = response.json()["token"]
    grant = (await users.find_one({"email": email}))["recovery"]
    assert grant["grant"] == recovery.token_digest(token) and "digest" not in grant
    body = {"email": email, "token": token, "password": "Changed123"}
    for weak in ("abc", "onlyletters", "a1" * 37):
        assert (await client.post("reset-password", json={**body, "password": weak})).status_code == 422
    assert (await client.post("reset-password", json={**body, "token": "a"*43})).status_code == 400
    assert (await client.post("reset-password", json=body)).status_code == 204
    assert (await client.post("reset-password", json=body)).status_code == 400
    assert (await client.get("me")).status_code == 401
    assert (await client.post("login", json={"email": email, "password": "Original1"})).status_code == 401
    assert (await client.post("login", json={"email": email, "password": "Changed123"})).status_code == 200
    assert (await client.get("me")).status_code == 200
    assert "recovery" not in await users.find_one({"email": email})


async def test_limits_expiration_and_resend(account, monkeypatch):
    client, email, messages, users = account
    values = iter([1, 2, 3, 4, 5, 6])
    monkeypatch.setattr(recovery.secrets, "randbelow", lambda _: next(values))
    key = {"email": email}

    async def check(code):
        return await client.post("verify-otp", json={**key, "code": code})

    async def resend():
        await users.update_one(key, {"$set": {"reset_sends.0": past}})
        await client.post("forgot-password", json=key)

    past = datetime.now(timezone.utc) - timedelta(minutes=6)
    await client.post("forgot-password", json=key)
    for _ in range(5):
        assert (await check("999999")).status_code == 400
    assert (await check("000001")).status_code == 400
    await resend()
    await users.update_one(key, {"$set": {"recovery.expires": past}})
    assert (await check("000002")).status_code == 400
    await resend()
    await resend()
    assert (await check("000003")).status_code == 400
    token = (await check("000004")).json()["token"]
    await users.update_one(key, {"$set": {"recovery.expires": past}})
    response = await client.post("reset-password", json={**key, "token": token, "password": "Changed123"})
    assert response.status_code == 400
    await resend()
    await resend()
    assert len(messages) == 5


def test_smtp(monkeypatch):
    smtp = MagicMock()
    monkeypatch.setattr(email_delivery.smtplib, "SMTP", smtp)
    for key, value in dict(HOST="smtp.example.com", PORT="587", FROM="shop@example.com",
                           USERNAME="sender", PASSWORD="test").items():
        monkeypatch.setenv("SMTP_" + key, value)
    recovery.send_code("owner@example.com", "012345")
    connection = smtp.return_value.__enter__.return_value
    connection.starttls.assert_called_once()
    connection.login.assert_called_once_with("sender", "test")
    message = connection.send_message.call_args.args[0]
    assert message["To"] == "owner@example.com"
    assert "012345" in message.get_content() and "5 minutes" in message.get_content()
