from datetime import datetime
from typing import Optional
from app.core.database import get_database

class ReportRepository:
    def __init__(self):
        self.db = get_database()
        self.daily_revenue_col = self.db["daily_revenue"]
        self.flight_occupancy_col = self.db["flight_occupancy"]
        self.route_popularity_col = self.db["route_popularity"]
        self.report_snapshots_col = self.db["report_snapshots"]
        self.airline_revenue_col = self.db["airline_revenue"] # Assume this exists for airline grouping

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
            {"$match": {"updated_at": {"$gte": from_date, "$lte": to_date}}},
            {"$group": {
                "_id": None,
                "totalRevenue": {"$sum": "$total_revenue"},
                "successfulBookings": {"$sum": "$successful_bookings"}
            }}
        ]
        rev_cursor = self.daily_revenue_col.aggregate(pipeline)
        rev_result = await rev_cursor.to_list(length=1)
        
        total_revenue = rev_result[0]["totalRevenue"] if rev_result else 0.0
        successful_bookings = rev_result[0]["successfulBookings"] if rev_result else 0

        # Aggregate flight_occupancy
        occ_pipeline = [
            {"$match": {"updated_at": {"$gte": from_date, "$lte": to_date}}},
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

    async def get_revenue_by_date(self, from_date: datetime, to_date: datetime, group_by: str) -> list:
        if group_by == "route":
            pipeline = [
                {"$match": {"updated_at": {"$gte": from_date, "$lte": to_date}}},
                {"$group": {
                    "_id": "$route_key",
                    "revenue": {"$sum": "$total_revenue"},
                    "bookingCount": {"$sum": "$bookings_count"}
                }},
                {"$project": {"_id": 0, "key": "$_id", "revenue": 1, "bookingCount": 1}},
                {"$sort": {"revenue": -1}}
            ]
            cursor = self.route_popularity_col.aggregate(pipeline)
        elif group_by == "airline":
            # Assuming airline_revenue collection exists and updated similarly
            pipeline = [
                {"$match": {"updated_at": {"$gte": from_date, "$lte": to_date}}},
                {"$group": {
                    "_id": "$airline_code",
                    "revenue": {"$sum": "$total_revenue"},
                    "bookingCount": {"$sum": "$successful_bookings"}
                }},
                {"$project": {"_id": 0, "key": "$_id", "revenue": 1, "bookingCount": 1}},
                {"$sort": {"revenue": -1}}
            ]
            cursor = self.airline_revenue_col.aggregate(pipeline)
        elif group_by == "day":
            pipeline = [
                {"$match": {"updated_at": {"$gte": from_date, "$lte": to_date}}},
                {"$group": {
                    "_id": "$date",
                    "revenue": {"$sum": "$total_revenue"},
                    "bookingCount": {"$sum": "$successful_bookings"}
                }},
                {"$project": {"_id": 0, "key": "$_id", "revenue": 1, "bookingCount": 1}},
                {"$sort": {"key": 1}}
            ]
            cursor = self.daily_revenue_col.aggregate(pipeline)
        else:
            raise ValueError(f"Invalid group_by value: {group_by}. Allowed values are 'airline', 'route', 'day'.")
            
        return await cursor.to_list(length=1000)

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: Optional[str] = None) -> list:
        match_query = {"updated_at": {"$gte": from_date, "$lte": to_date}}
        if flight_id:
            match_query["flight_id"] = flight_id
            
        pipeline = [
            {"$match": match_query},
            {"$project": {
                "_id": 0,
                "flight_id": 1,
                "total_seats": 1,
                "sold_seats": 1,
                "status": 1,
                "load_factor": {
                    "$cond": [
                        {"$eq": ["$total_seats", 0]},
                        0,
                        {"$divide": ["$sold_seats", "$total_seats"]}
                    ]
                }
            }},
            {"$sort": {"load_factor": -1}}
        ]
        cursor = self.flight_occupancy_col.aggregate(pipeline)
        return await cursor.to_list(length=1000)
    
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime) -> list:
        cursor = self.report_snapshots_col.find(
            {
                "snapshot_type": snapshot_type,
                "period_start": {"$gte": from_date},
                "period_end": {"$lte": to_date}
            }
        ).sort("created_at", -1)
        return await cursor.to_list(length=100)
        
    async def save_snapshot(self, snapshot_data: dict):
        snapshot_data["created_at"] = datetime.utcnow()
        await self.report_snapshots_col.insert_one(snapshot_data)
