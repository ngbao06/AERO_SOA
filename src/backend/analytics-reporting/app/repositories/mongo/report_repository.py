from datetime import datetime, timezone
from decimal import Decimal
from pymongo.errors import DuplicateKeyError
from app.core.database import get_database


class ReportDimensionUnavailable(RuntimeError):
    """The existing read model cannot answer this dimension and date range."""


def utc_datetime(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def money_string(value) -> str:
    if hasattr(value, "to_decimal"):
        value = value.to_decimal()
    return f"{Decimal(str(value)):.2f}"


class ReportRepository:
    def __init__(self, db=None):
        self._db = db

    @property
    def db(self):
        return self._db if self._db is not None else get_database()

    @property
    def daily_revenue_col(self):
        db = self.db
        return db["daily_revenue"] if db is not None else None

    @property
    def flight_occupancy_col(self):
        db = self.db
        return db["flight_occupancy"] if db is not None else None

    @property
    def route_popularity_col(self):
        db = self.db
        return db["route_popularity"] if db is not None else None

    @property
    def report_snapshots_col(self):
        db = self.db
        return db["report_snapshots"] if db is not None else None

    # --- Writers (Event Handlers) ---
    
    async def increment_daily_revenue(self, date_str: str, amount: float):
        await self.daily_revenue_col.update_one(
            {"date": date_str},
            {
                "$inc": {
                    "total_revenue": float(amount),
                    "successful_bookings": 1
                },
                "$set": {
                    "updated_at": datetime.utcnow()
                }
            },
            upsert=True
        )

    async def init_flight_occupancy(self, flight_id: str, departure_time: datetime, total_seats: int):
        await self.flight_occupancy_col.update_one(
            {"flight_id": flight_id},
            {
                "$setOnInsert": {
                    "flight_id": flight_id,
                    "departure_time": departure_time,
                    "total_seats": total_seats,
                    "sold_seats": 0,
                    "status": "SCHEDULED"
                },
                "$set": {
                    "updated_at": datetime.utcnow()
                }
            },
            upsert=True
        )

    async def increment_sold_seats(self, flight_id: str, count: int = 1):
        await self.flight_occupancy_col.update_one(
            {"flight_id": flight_id},
            {
                "$inc": {"sold_seats": count},
                "$set": {"updated_at": datetime.utcnow()}
            },
            upsert=True
        )

    async def update_flight_status(self, flight_id: str, new_status: str):
        await self.flight_occupancy_col.update_one(
            {"flight_id": flight_id},
            {
                "$set": {
                    "status": new_status,
                    "updated_at": datetime.utcnow()
                }
            },
            upsert=True
        )

    async def increment_route_popularity(self, route_key: str, amount: float):
        await self.route_popularity_col.update_one(
            {"route_key": route_key},
            {
                "$inc": {
                    "bookings_count": 1,
                    "total_revenue": float(amount)
                },
                "$set": {
                    "updated_at": datetime.utcnow()
                }
            },
            upsert=True
        )

    # --- Readers (Query APIs) ---
    
    async def get_dashboard_metrics(self, from_date: datetime, to_date: datetime) -> dict:
        # Aggregate daily_revenue
        pipeline = [
            {"$match": {"date": {"$gte": utc_datetime(from_date).date().isoformat(),
                                  "$lte": utc_datetime(to_date).date().isoformat()}}},
            {"$group": {
                "_id": None,
                "totalRevenue": {"$sum": {"$toDecimal": "$total_revenue"}},
                "successfulBookings": {"$sum": "$successful_bookings"}
            }}
        ]
        rev_cursor = self.daily_revenue_col.aggregate(pipeline)
        rev_result = await rev_cursor.to_list(length=1)
        
        total_revenue = money_string(rev_result[0]["totalRevenue"] if rev_result else 0)
        successful_bookings = rev_result[0]["successfulBookings"] if rev_result else 0

        # Aggregate flight_occupancy
        occ_pipeline = [
            {"$match": {"departure_time": {"$gte": utc_datetime(from_date), "$lte": utc_datetime(to_date)}}},
            {"$group": {
                "_id": None,
                "totalSeats": {"$sum": "$total_seats"},
                "soldSeats": {"$sum": "$sold_seats"}
            }}
        ]
        occ_cursor = self.flight_occupancy_col.aggregate(occ_pipeline)
        occ_result = await occ_cursor.to_list(length=1)
        
        total_seats = occ_result[0]["totalSeats"] if occ_result else 0
        sold_seats = occ_result[0]["soldSeats"] if occ_result else 0
        
        load_factor = (sold_seats / total_seats) if total_seats > 0 else 0.0

        return {
            "totalRevenue": total_revenue,
            "successfulBookings": successful_bookings,
            "soldSeats": sold_seats,
            "totalSeats": total_seats,
            "loadFactor": round(load_factor, 2)
        }

    async def get_revenue_by_date(self, from_date: datetime, to_date: datetime, group_by: str = "day") -> list:
        if group_by == "airline":
            raise ReportDimensionUnavailable("The current reporting schema has no airline revenue dimension.")
        if group_by == "route":
            raise ReportDimensionUnavailable("Route totals have no business date; a date-filtered route report is unavailable.")
        if group_by != "day":
            raise ValueError("Unsupported revenue grouping")
        pipeline = [
            {"$match": {"date": {"$gte": utc_datetime(from_date).date().isoformat(),
                                  "$lte": utc_datetime(to_date).date().isoformat()}}},
            {"$group": {"_id": "$date", "revenue": {"$sum": {"$toDecimal": "$total_revenue"}},
                        "bookingCount": {"$sum": "$successful_bookings"}}},
            {"$sort": {"_id": 1}},
        ]
        rows = await self.daily_revenue_col.aggregate(pipeline).to_list(length=None)
        return [{"key": row["_id"], "revenue": money_string(row["revenue"]),
                 "bookingCount": row["bookingCount"]} for row in rows]


    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: str = None) -> tuple:
        match_stage = {"departure_time": {"$gte": utc_datetime(from_date), "$lte": utc_datetime(to_date)}}
        if flight_id:
            match_stage["flight_id"] = flight_id
            
        pipeline = [
            {"$match": match_stage},
            {"$group": {
                "_id": None,
                "sold_seats": {"$sum": "$sold_seats"},
                "total_seats": {"$sum": "$total_seats"}
            }}
        ]
        cursor = self.flight_occupancy_col.aggregate(pipeline)
        result = await cursor.to_list(length=1)
        if result:
            return result[0]["sold_seats"], result[0]["total_seats"]
        return 0, 0
    
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime) -> list:
        cursor = self.report_snapshots_col.find(
            {
                "snapshot_type": snapshot_type,
                "period_start": {"$lte": utc_datetime(to_date)},
                "period_end": {"$gte": utc_datetime(from_date)}
            }
        ).sort("period_start", -1)
        return await cursor.to_list(length=100)
        
    async def save_snapshot(self, snapshot_data: dict):
        snapshot_data = {**snapshot_data, "created_at": datetime.now(timezone.utc)}
        identity = {field: snapshot_data[field] for field in ("snapshot_type", "period_start", "period_end")}
        try:
            await self.report_snapshots_col.replace_one(identity, snapshot_data, upsert=True)
        except DuplicateKeyError:
            # Concurrent deliveries of the same job must update the same snapshot.
            await self.report_snapshots_col.replace_one(identity, snapshot_data)
