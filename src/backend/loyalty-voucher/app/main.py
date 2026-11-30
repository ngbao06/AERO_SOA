from fastapi import FastAPI, Request, HTTPException, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from contextlib import suppress
from datetime import datetime, timezone
import uuid

from app.core.database import connect_to_mongo, close_mongo_connection, AsyncSessionLocal, get_mongo_db
from app.messaging.connection import rabbitmq_manager
from sqlalchemy import text
from app.messaging.consumer import start_consumers
from app.api.v1.tier_rules import router as tier_rules_router
from app.api.v1.vouchers import router as vouchers_router
from app.api.v1.loyalty import router as loyalty_router
from app.schemas.envelope import APIResponse
from app.middlewares.auth_middleware import AuthMiddleware
from app.core.config import settings
from prometheus_fastapi_instrumentator import Instrumentator
import asyncio

@asynccontextmanager
async def lifespan(app: FastAPI):
    consumer_task = None
    try:
        await connect_to_mongo()
        await rabbitmq_manager.connect()
        consumer_task = asyncio.create_task(start_consumers())
        yield
    finally:
        try:
            if consumer_task is not None:
                consumer_task.cancel()
                with suppress(asyncio.CancelledError):
                    await consumer_task
        finally:
            try:
                await rabbitmq_manager.close()
            finally:
                await close_mongo_connection()

app = FastAPI(
    title="AERO Loyalty and Voucher Service",
    description="Microservice for Loyalty Points, Membership Tiers, and Vouchers in AERO_SOA",
    version="1.0.0",
    lifespan=lifespan
)

Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-Id", "X-CSRF-Token", "Idempotency-Key"],
)

app.add_middleware(AuthMiddleware)

# Custom exception handlers adhering to AI_RULES.md standard envelope
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
    code_map = {
        400: "VALIDATION_ERROR",
        401: "AUTHENTICATION_REQUIRED",
        403: "FORBIDDEN",
        404: "RESOURCE_NOT_FOUND",
        409: "RESOURCE_CONFLICT",
        422: "BUSINESS_RULE_VIOLATION",
        500: "INTERNAL_SERVER_ERROR"
    }
    error_code = code_map.get(exc.status_code, "ERROR")
    message = exc.detail
    if isinstance(exc.detail, dict):
        error_code = exc.detail.get("code", error_code)
        message = exc.detail.get("message", "Request failed")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "message": str(message),
            "data": None,
            "error": {
                "code": error_code,
                "details": []
            },
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "requestId": request_id
        }
    )

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
    details = []
    for err in exc.errors():
        field = " -> ".join(str(loc) for loc in err["loc"])
        details.append({"field": field, "message": err["msg"]})
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "success": False,
            "message": "Validation error",
            "data": None,
            "error": {
                "code": "VALIDATION_ERROR",
                "details": details
            },
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "requestId": request_id
        }
    )

# Include Routers
app.include_router(tier_rules_router)
app.include_router(vouchers_router)
app.include_router(loyalty_router)

@app.get("/health", tags=["Health"])
async def health_check(request: Request):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id") or str(uuid.uuid4())
    return APIResponse.ok(
        data={"status": "UP"},
        message="Loyalty & Voucher Service is healthy",
        request_id=request_id
    )


@app.get("/ready", tags=["Health"])
async def readiness_check(request: Request):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id") or str(uuid.uuid4())
    checks = {"postgres": "DOWN", "mongo": "DOWN", "rabbitmq": "DOWN"}
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        checks["postgres"] = "UP"
    except Exception:
        checks["postgres"] = "DOWN"

    try:
        mongo_db = get_mongo_db()
        if mongo_db is not None:
            await mongo_db.command("ping")
            checks["mongo"] = "UP"
    except Exception:
        checks["mongo"] = "DOWN"

    if (
        rabbitmq_manager._is_connected
        and rabbitmq_manager.connection is not None
        and not getattr(rabbitmq_manager.connection, "is_closed", False)
    ):
        checks["rabbitmq"] = "UP"

    all_up = all(state == "UP" for state in checks.values())
    if not all_up:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "success": False,
                "message": "Loyalty & Voucher Service is not ready",
                "data": {"status": "DOWN", "checks": checks},
                "error": {"code": "SERVICE_UNAVAILABLE", "details": []},
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "requestId": request_id,
            },
        )
    return APIResponse.ok(
        data={"status": "READY", "checks": checks},
        message="Loyalty & Voucher Service is ready",
        request_id=request_id,
    )
