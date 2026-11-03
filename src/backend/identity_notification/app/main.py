from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.backend.identity_notification.app.api.v1.router import router as v1_router
from src.backend.identity_notification.app.core.config import settings
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.utils.exception_handlers import register_exception_handlers
from src.backend.shared.utils.request_id import RequestIdMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup actions
    yield
    # Shutdown actions


app = FastAPI(
    title="AERO_SOA — Identity & Notification Service",
    description="Identity authentication, RBAC, RS256 token issuance and notifications.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Middlewares
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestIdMiddleware)

# Exceptions
register_exception_handlers(app)


# Health & Ready
@app.get("/health", tags=["Health"], operation_id="healthCheck")
@app.get("/api/v1/health", tags=["Health"], operation_id="getIdentityHealth")
async def health_check():
    return ResponseEnvelope.ok({"status": "UP", "service": settings.SERVICE_NAME})


@app.get("/ready", tags=["Health"])
async def ready_check():
    return ResponseEnvelope.ok({"status": "READY", "service": settings.SERVICE_NAME})


# Routers
app.include_router(v1_router)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
