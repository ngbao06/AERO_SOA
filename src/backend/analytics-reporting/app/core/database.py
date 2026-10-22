from motor.motor_asyncio import AsyncIOMotorClient
import logging
from .config import settings

logger = logging.getLogger(__name__)

class Database:
    client: AsyncIOMotorClient = None
    db = None

db_instance = Database()

async def connect_to_mongo():
    logger.info("Connecting to MongoDB...")
    db_instance.client = AsyncIOMotorClient(settings.MONGODB_URL, tz_aware=True)
    
    # Parse the database name from the URL, or default to reporting_db
    # e.g., mongodb://user:pass@localhost:27017/reporting_db?authSource=admin
    db_name = settings.MONGODB_URL.split("/")[-1].split("?")[0]
    if not db_name:
        db_name = "reporting_db"
        
    db_instance.db = db_instance.client[db_name]
    try:
        await db_instance.client.admin.command("ping")
        await db_instance.db["daily_revenue"].create_index("date", name="idx_revenue_business_date")
        await db_instance.db["flight_occupancy"].create_index("departure_time", name="idx_occupancy_departure")
        await db_instance.db["report_snapshots"].create_index(
            [("snapshot_type", 1), ("period_start", 1), ("period_end", 1)],
            unique=True, name="uq_snapshot_business_period",
            partialFilterExpression={"snapshot_type": {"$type": "string"},
                                     "period_start": {"$type": "date"}, "period_end": {"$type": "date"}},
        )
    except Exception:
        db_instance.client.close()
        db_instance.client = db_instance.db = None
        raise
    logger.info(f"Connected to MongoDB database: {db_name}")

async def close_mongo_connection():
    logger.info("Closing MongoDB connection...")
    if db_instance.client:
        db_instance.client.close()
        logger.info("MongoDB connection closed")

def get_database():
    return db_instance.db
