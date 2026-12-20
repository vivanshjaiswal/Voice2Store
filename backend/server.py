import asyncio
import logging
import os
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from lib.db import client, ensure_indexes  # noqa: E402
from routers import auth, builder, customers, orders, payments, products, public, websites  # noqa: E402

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("voice2store")

MAX_JSON_BYTES = 1 * 1024 * 1024
MAX_UPLOAD_BYTES = 6 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Customer/store isolation migration must finish before any API route can serve data.
    await ensure_indexes()
    app.state.order_expiry_task = asyncio.create_task(_expire_orders_periodically())
    yield
    app.state.order_expiry_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.order_expiry_task
    client.close()


async def _expire_orders_periodically():
    from routers.orders import expire_stale_orders_once
    while True:
        try:
            await expire_stale_orders_once()
        except Exception:
            logger.exception("Order expiry sweep failed")
        await asyncio.sleep(10)


app = FastAPI(title="Voice2Store API", lifespan=lifespan)
api_router = APIRouter(prefix="/api")


@app.middleware("http")
async def body_size_limit(request: Request, call_next):
    length = request.headers.get("content-length")
    limit = MAX_UPLOAD_BYTES if request.url.path.startswith("/api/uploads") else MAX_JSON_BYTES
    if length and length.isdigit() and int(length) > limit:
        return JSONResponse({"detail": "Request body is too large"}, status_code=413)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    """Centralised 422: keep FastAPI's detail list and add one human-readable message."""
    errors = exc.errors()
    first = errors[0] if errors else {}
    field = ".".join(str(p) for p in first.get("loc", [])[1:]) or "request"
    msg = str(first.get("msg", "Invalid input")).replace("Value error, ", "")
    return JSONResponse({"detail": errors and [{"loc": e.get("loc"), "msg": e.get("msg")} for e in errors],
                         "message": f"{field}: {msg}"}, status_code=422)


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    if isinstance(exc, HTTPException):
        raise exc
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse({"detail": "Something went wrong on our side. Please try again."}, status_code=500)


@api_router.get("/")
async def root():
    return {"message": "Voice2Store API"}
@api_router.get("/health")
async def health():
    return {
        "status": "ok",
        "storage": True
    }


for r in (auth.router, customers.router, builder.router, websites.router, products.router, public.router, orders.router, payments.router):
    api_router.include_router(r)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Must stay last: routes registered after this line are never served.
app.include_router(api_router)
