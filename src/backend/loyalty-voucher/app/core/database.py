from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import settings

# --- PostgreSQL Setup ---
postgres_engine = create_async_engine(
    settings.postgres_uri,
    echo=False,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10
)
AsyncSessionLocal = async_sessionmaker(
    bind=postgres_engine,
    class_=AsyncSession,
    expire_on_commit=False
)

async def get_db_session() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session


# --- MongoDB Setup ---
class MongoDBClient:
    client: AsyncIOMotorClient = None
    db = None

mongo_db_client = MongoDBClient()

async def connect_to_mongo():
    mongo_db_client.client = AsyncIOMotorClient(settings.mongo_uri)
    mongo_db_client.db = mongo_db_client.client[settings.MONGO_DB]
    await mongo_db_client.client.admin.command("ping")
    db = mongo_db_client.db
    await db["processed_commands"].create_index("commandId", name="idx_processed_command_id")
    await db["processed_commands"].create_index("operationKey", name="idx_processed_operation_key")
    await db["loyalty_flight_events"].create_index(
        [("flight_id", 1), ("completed_at", 1)], name="idx_pending_flight_completion")
    await db["voucher_audit_trail"].create_index(
        [("voucherId", 1), ("timestamp", -1)], name="idx_voucher_audit_history"
    )
    await db["voucher_audit_trail"].create_index(
        [("sagaId", 1), ("timestamp", -1)], name="idx_voucher_audit_saga"
    )
    print(f"Connected to MongoDB: {settings.MONGO_DB}")

async def close_mongo_connection():
    if mongo_db_client.client:
        mongo_db_client.client.close()
        print("MongoDB connection closed.")

def get_mongo_db():
    return mongo_db_client.db
