from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from src.backend.analytics_reporting.app.core.config import settings

_mongo_client: Optional[AsyncIOMotorClient] = None


def get_mongo_client() -> AsyncIOMotorClient:
    global _mongo_client
    if _mongo_client is None:
        _mongo_client = AsyncIOMotorClient(
            settings.MONGO_URI,
            serverSelectionTimeoutMS=3000,
            connectTimeoutMS=3000,
        )
    return _mongo_client


def get_analytics_db() -> AsyncIOMotorDatabase:
    client = get_mongo_client()
    return client[settings.MONGO_DB_NAME]
