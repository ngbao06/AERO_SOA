from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from src.backend.payment.app.api.v1.router import router as v1_router
from src.backend.payment.app.core.config import settings
from src.backend.payment.app.core.database import engine
from src.backend.payment.app.core.redis_idempotency import get_redis_client
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.utils.exception_handlers import register_exception_handlers
from src.backend.shared.utils.request_id import RequestIdMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title="AERO_SOA — Payment Service",
    description="VNPay & MoMo sandbox integration, idempotency and outbox transactional pattern.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestIdMiddleware)

register_exception_handlers(app)


@app.get("/health", tags=["Health"])
async def health_check():
    return ResponseEnvelope.ok({"status": "UP", "service": settings.SERVICE_NAME})


@app.get("/ready", tags=["Health"])
async def ready_check():
    db_ok = False
    redis_ok = False

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False

    try:
        r = get_redis_client()
        await r.ping()
        redis_ok = True
    except Exception:
        redis_ok = False

    if not db_ok and not redis_ok:
        return ResponseEnvelope.ok(
            {
                "status": "DEGRADED",
                "service": settings.SERVICE_NAME,
                "database": "DISCONNECTED",
                "redis": "DISCONNECTED",
            }
        )

    return ResponseEnvelope.ok(
        {
            "status": "READY",
            "service": settings.SERVICE_NAME,
            "database": "CONNECTED" if db_ok else "DISCONNECTED",
            "redis": "CONNECTED" if redis_ok else "DISCONNECTED",
        }
    )


app.include_router(v1_router)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
