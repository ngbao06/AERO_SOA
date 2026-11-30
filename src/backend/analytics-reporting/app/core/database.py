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
        await db_instance.db["flight_occupancy"].create_index(
            [("flight_id", 1), ("departure_time", 1)], name="idx_occupancy_flight_departure")
        await db_instance.db["route_popularity"].create_index(
            "route_key", unique=True, name="idx_route_key_unique",
            partialFilterExpression={"route_key": {"$type": "string"}})
        await db_instance.db["daily_revenue"].create_index(
            "date", unique=True, name="uq_revenue_date",
            partialFilterExpression={"date": {"$type": "string"}})
        await db_instance.db["flight_occupancy"].create_index(
            "flight_id", unique=True, name="uq_occupancy_flight",
            partialFilterExpression={"flight_id": {"$type": "string"}})
        events = db_instance.db["processed_events"]
        await events.create_index("event_id", unique=True, name="uq_reporting_event",
                                  partialFilterExpression={"event_id": {"$type": "string"}})
        await events.create_index("business_key", unique=True, name="uq_reporting_business_event",
                                  partialFilterExpression={"business_key": {"$type": "string"}})
        await events.create_index([("event_type", 1), ("date", 1)], name="idx_event_revenue_date")
        await events.create_index([("event_type", 1), ("date", 1), ("route_key", 1)], name="idx_event_revenue_route")
        await events.create_index([("event_type", 1), ("date", 1), ("airline_code", 1)], name="idx_event_revenue_airline")
        await db_instance.db["flight_dimensions"].create_index(
            "flight_id", unique=True, name="uq_flight_dimensions_id")
        await events.create_index([("event_type", 1), ("booking_id", 1)], name="idx_event_booking")
        await events.create_index([("event_type", 1), ("flight_id", 1)], name="idx_event_flight")
        await events.create_index([("state", 1), ("next_attempt_at", 1), ("received_at", 1)], name="idx_event_pending")
        await events.create_index(
            [("event_type", 1), ("route_state", 1), ("next_route_attempt_at", 1), ("received_at", 1)],
            name="idx_event_pending_route")
        await db_instance.db["flight_occupancy"].create_index(
            "route_key", name="idx_occupancy_route")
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


async def main():
    try:
        await connect_to_mongo()
        print("Analytics indexes are ready. Existing data was preserved.")
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
