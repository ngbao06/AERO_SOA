from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from contextlib import suppress
import asyncio
import logging
import uuid
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.core.database import connect_to_mongo, close_mongo_connection, get_database
from app.messaging.connection import rabbitmq
from app.messaging.consumer import start_consumer
from app.api.v1 import reports
from app.middlewares.auth_middleware import AuthMiddleware
from app.schemas.envelope import success_response
from prometheus_fastapi_instrumentator import Instrumentator

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting up Analytics & Reporting Service...")
    await connect_to_mongo()
    
    consumer_task = asyncio.create_task(start_consumer())
    try:
        yield
    finally:
        consumer_task.cancel()
        try:
            with suppress(asyncio.CancelledError):
                await consumer_task
        finally:
            try:
                await rabbitmq.close()
            finally:
                await close_mongo_connection()

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url="/openapi.json",
    lifespan=lifespan
)

Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-Id", "X-CSRF-Token"],
)

app.add_middleware(AuthMiddleware)

def get_error_code(status_code: int) -> str:
    mapping = {
        400: "VALIDATION_ERROR",
        401: "AUTHENTICATION_REQUIRED",
        403: "FORBIDDEN",
        404: "RESOURCE_NOT_FOUND",
        409: "RESOURCE_CONFLICT",
        422: "BUSINESS_RULE_VIOLATION",
        500: "INTERNAL_SERVER_ERROR"
    }
    return mapping.get(status_code, "HTTP_EXCEPTION")

@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id")
    if request_id:
        try:
            uuid.UUID(request_id)
        except (ValueError, AttributeError):
            request_id = str(uuid.uuid4())
    else:
        request_id = str(uuid.uuid4())
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "message": exc.detail,
            "data": None,
            "error": {"code": get_error_code(exc.status_code), "details": []},
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "requestId": request_id
        }
    )

@app.exception_handler(PyMongoError)
async def mongo_exception_handler(request: Request, exc: PyMongoError):
    return await http_exception_handler(request, HTTPException(
        status_code=503, detail="Reporting database is unavailable or the query timed out."))


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id")
    if request_id:
        try:
            uuid.UUID(request_id)
        except (ValueError, AttributeError):
            request_id = str(uuid.uuid4())
    else:
        request_id = str(uuid.uuid4())
    details = [{"field": ".".join(map(str, err["loc"])), "issue": err["msg"]} for err in exc.errors()]
    return JSONResponse(
        status_code=400,
        content={
            "success": False,
            "message": "Validation failed",
            "data": None,
            "error": {"code": "VALIDATION_ERROR", "details": details},
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "requestId": request_id
        }
    )


app.include_router(reports.router, prefix="/api/v1")

@app.get("/health")
async def health_check(request: Request):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id") or str(uuid.uuid4())
    return success_response(
        data={"status": "UP", "service": settings.PROJECT_NAME},
        message="Analytics & Reporting Service is healthy",
        request_id=request_id,
    )


@app.get("/ready")
async def readiness_check(request: Request):
    request_id = getattr(request.state, "request_id", None) or request.headers.get("x-request-id") or str(uuid.uuid4())
    checks = {"mongo": "DOWN", "rabbitmq": "DOWN"}
    try:
        db = get_database()
        if db is not None:
            await db.command("ping")
            checks["mongo"] = "UP"
    except Exception:
        checks["mongo"] = "DOWN"

    if (
        getattr(rabbitmq, "connection", None) is not None
        and not getattr(rabbitmq.connection, "is_closed", False)
        and getattr(rabbitmq, "channel", None) is not None
    ):
        checks["rabbitmq"] = "UP"

    if not all(val == "UP" for val in checks.values()):
        return JSONResponse(
            status_code=503,
            content={
                "success": False,
                "message": "Analytics & Reporting Service is not ready",
                "data": {"status": "DOWN", "checks": checks},
                "error": {"code": "SERVICE_UNAVAILABLE", "details": []},
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "requestId": request_id,
            },
        )
    return success_response(
        data={"status": "READY", "service": settings.PROJECT_NAME, "checks": checks},
        message="Analytics & Reporting Service is ready",
        request_id=request_id,
    )
