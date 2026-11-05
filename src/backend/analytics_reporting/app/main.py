from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.backend.analytics_reporting.app.api.v1.router import router as v1_router
from src.backend.analytics_reporting.app.core.config import settings
from src.backend.analytics_reporting.app.core.database import get_mongo_client
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.utils.exception_handlers import register_exception_handlers
from src.backend.shared.utils.request_id import RequestIdMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title="AERO_SOA — Analytics & Reporting Service",
    description="CQRS Read-model, aggregated flight revenue, customer booking statistics and operational metrics.",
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
    mongo_ok = False
    try:
        client = get_mongo_client()
        client.admin.command("ping")
        mongo_ok = True
    except Exception:
        mongo_ok = False

    if not mongo_ok:
        return ResponseEnvelope.ok(
            {
                "status": "DEGRADED",
                "service": settings.SERVICE_NAME,
                "mongodb": "DISCONNECTED",
            }
        )

    return ResponseEnvelope.ok(
        {
            "status": "READY",
            "service": settings.SERVICE_NAME,
            "mongodb": "CONNECTED",
        }
    )


app.include_router(v1_router)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
