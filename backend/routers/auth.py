import uuid
from datetime import datetime, timezone

from fastapi import BackgroundTasks, APIRouter, Depends, HTTPException, Request, Response
from pymongo.errors import DuplicateKeyError

from lib.db import db
from lib.security import (COOKIE_NAME, JWT_TTL_DAYS, create_token, current_user, hash_password, rate_limit,
                          verify_password)
from models.schemas import LoginIn, ProfileUpdate, RegisterIn, SessionOut, UserOut
from routers.deps import aware
from models.schemas import RecoveryEmail, VerifyCode, ResetPassword
from services import recovery

router = APIRouter(prefix="/auth", tags=["auth"])

def _set_cookie(
    request: Request,
    response: Response,
    user_id: str,
    version: int = 0
) -> None:
    secure = request.headers.get(
        "x-forwarded-proto", request.url.scheme
    ) == "https"

    response.set_cookie(
        COOKIE_NAME,
        create_token(user_id, version),
        httponly=True,
        secure=secure,
        samesite="none" if secure else "lax",
        max_age=JWT_TTL_DAYS * 86400,
        path="/",
    )

@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response):
    secure = request.headers.get(
        "x-forwarded-proto", request.url.scheme
    ) == "https"

    response.delete_cookie(
        COOKIE_NAME,
        path="/",
        secure=secure,
        httponly=True,
        samesite="none" if secure else "lax",
    )

    response.status_code = 204
    return response



@router.post("/register", response_model=UserOut, status_code=201, dependencies=[rate_limit("auth", 20, 60)])
async def register(body: RegisterIn, request: Request, response: Response):
    email = body.email.lower()
    doc = {"id": str(uuid.uuid4()), "name": body.name.strip(), "email": email,
           "password_hash": hash_password(body.password), "created_at": datetime.now(timezone.utc)}
    try:
        await db.users.insert_one(doc.copy())
    except DuplicateKeyError:
        raise HTTPException(409, "An account with this email already exists")
    _set_cookie(request, response, doc["id"])
    return UserOut(**doc)


@router.post("/login", response_model=UserOut, dependencies=[rate_limit("auth", 20, 60)])
async def login(body: LoginIn, request: Request, response: Response):
    user = await db.users.find_one({"email": body.email.lower()}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Incorrect email or password")
    _set_cookie(request, response, user["id"], user.get("session_version", 0))
    return UserOut(**aware(user))


@router.post("/logout", status_code=204)
async def logout():
    resp = Response(status_code=204)
    resp.delete_cookie(COOKIE_NAME, path="/")
    return resp


@router.get("/me", response_model=UserOut)
async def me(user: dict = Depends(current_user)):
    return UserOut(**aware(user))


@router.get("/session", response_model=SessionOut)
async def session(request: Request):
    """Never 401s: lets the frontend ask 'am I logged in?' without a console error for visitors."""
    try:
        return SessionOut(user=UserOut(**aware(await current_user(request))))
    except HTTPException:
        return SessionOut(user=None)


@router.patch("/me", response_model=UserOut)
async def update_me(body: ProfileUpdate, user: dict = Depends(current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"name": body.name.strip()}})
    user["name"] = body.name.strip()
    return UserOut(**aware(user))


@router.post("/forgot-password", status_code=202, dependencies=[rate_limit("forgot", 10, 600)])
async def forgot_password(body: RecoveryEmail, tasks: BackgroundTasks):
    tasks.add_task(recovery.issue, body.email.lower())
    return {"message": "If this email is registered, a code will be sent when eligible."}


@router.post("/verify-otp", dependencies=[rate_limit("verify-reset", 30, 600)])
async def verify_otp(body: VerifyCode, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"token": await recovery.verify(body.email.lower(), body.code)}


@router.post("/reset-password", dependencies=[rate_limit("reset", 15, 600)])
async def reset_password(body: ResetPassword):
    await recovery.reset(body.email.lower(), body.token, body.password)
    return Response(status_code=204)
