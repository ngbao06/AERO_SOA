from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
import logging

from app.core.config import settings
from app.core.database import connect_to_mongo, close_mongo_connection
from app.messaging.connection import rabbitmq
from app.messaging.consumer import start_consumer
from app.api.v1 import reports

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting up Analytics & Reporting Service...")
    await connect_to_mongo()
    
    # Connect to RabbitMQ
    await rabbitmq.connect()
    
    # Start the consumer in the background
    asyncio.create_task(start_consumer())
    
    yield
    
    # Shutdown
    logger.info("Shutting down Analytics & Reporting Service...")
    await close_mongo_connection()
    await rabbitmq.close()

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url="/openapi.json",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(reports.router, prefix="/api/v1")

@app.get("/health")
async def health_check():
    return {"status": "ok", "service": settings.PROJECT_NAME}
