from datetime import datetime, timezone, timedelta
from decimal import Decimal
from pymongo.errors import DuplicateKeyError
from pymongo import ReturnDocument
from bson.decimal128 import Decimal128
from app.core.database import get_database
from app.core.config import settings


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
        rev_cursor = self.daily_revenue_col.aggregate(pipeline, maxTimeMS=settings.QUERY_TIMEOUT_MS)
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
        occ_cursor = self.flight_occupancy_col.aggregate(occ_pipeline, maxTimeMS=settings.QUERY_TIMEOUT_MS)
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

    async def get_revenue_by_date(self, from_date: datetime, to_date: datetime, group_by: str = "day", page=1, page_size=50) -> tuple:
        if group_by not in ("day", "route", "airline"):
            raise ValueError("Unsupported revenue grouping")
        if group_by != "day":
            field = "route_key" if group_by == "route" else "airline_code"
            pipeline = [
                {"$match": {"event_type": {"$in": ["PaymentCompleted", "PaymentRefunded"]},
                            "date": {"$gte": utc_datetime(from_date).date().isoformat(),
                                     "$lte": utc_datetime(to_date).date().isoformat()},
                            "route_state": "done", field: {"$type": "string"}}},
                {"$group": {"_id": "$" + field,
                            "revenue": {"$sum": {"$cond": [
                                {"$eq": ["$event_type", "PaymentCompleted"]},
                                {"$toDecimal": "$payload.amount"},
                                {"$multiply": [{"$toDecimal": "$payload.amount"}, -1]},
                            ]}},
                            "bookingCount": {"$sum": {"$cond": [
                                {"$eq": ["$event_type", "PaymentCompleted"]}, 1, -1,
                            ]}}}},
                {"$sort": {"_id": 1}},
                {"$facet": {"items": [{"$skip": (page - 1) * page_size}, {"$limit": page_size}],
                            "metadata": [{"$count": "total"}]}},
            ]
            result = (await self.db["processed_events"].aggregate(
                pipeline, maxTimeMS=settings.QUERY_TIMEOUT_MS).to_list(length=1))[0]
            total = result["metadata"][0]["total"] if result["metadata"] else 0
            return ([{"key": row["_id"], "revenue": money_string(row["revenue"]),
                      "bookingCount": row["bookingCount"]} for row in result["items"]], total)
        pipeline = [
            {"$match": {"date": {"$gte": utc_datetime(from_date).date().isoformat(),
                                  "$lte": utc_datetime(to_date).date().isoformat()}}},
            {"$group": {"_id": "$date", "revenue": {"$sum": {"$toDecimal": "$total_revenue"}},
                        "bookingCount": {"$sum": "$successful_bookings"}}},
            {"$sort": {"_id": 1}},
            {"$facet": {"items": [{"$skip": (page - 1) * page_size}, {"$limit": page_size}],
                        "metadata": [{"$count": "total"}]}},
        ]
        result = (await self.daily_revenue_col.aggregate(
            pipeline, maxTimeMS=settings.QUERY_TIMEOUT_MS).to_list(length=1))[0]
        total = result["metadata"][0]["total"] if result["metadata"] else 0
        return ([{"key": row["_id"], "revenue": money_string(row["revenue"]),
                  "bookingCount": row["bookingCount"]} for row in result["items"]], total)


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
        cursor = self.flight_occupancy_col.aggregate(pipeline, maxTimeMS=settings.QUERY_TIMEOUT_MS)
        result = await cursor.to_list(length=1)
        if result:
            return result[0]["sold_seats"], result[0]["total_seats"]
        return 0, 0
    
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime, page=1, page_size=50) -> tuple:
        cursor = self.report_snapshots_col.find(
            {
                "snapshot_type": snapshot_type,
                "period_start": {"$lte": utc_datetime(to_date)},
                "period_end": {"$gte": utc_datetime(from_date)}
            }
        ).sort([("period_start", -1), ("_id", -1)]).skip((page - 1) * page_size).limit(page_size)
        cursor = cursor.max_time_ms(settings.QUERY_TIMEOUT_MS)
        total = await self.report_snapshots_col.count_documents(
            {"snapshot_type": snapshot_type, "period_start": {"$lte": utc_datetime(to_date)},
             "period_end": {"$gte": utc_datetime(from_date)}}, maxTimeMS=settings.QUERY_TIMEOUT_MS)
        return await cursor.to_list(length=page_size), total
        
    async def save_snapshot(self, snapshot_data: dict):
        snapshot_data = {**snapshot_data, "created_at": datetime.now(timezone.utc)}
        identity = {field: snapshot_data[field] for field in ("snapshot_type", "period_start", "period_end")}
        try:
            await self.report_snapshots_col.replace_one(identity, snapshot_data, upsert=True)
        except DuplicateKeyError:
            # Concurrent deliveries of the same job must update the same snapshot.
            await self.report_snapshots_col.replace_one(identity, snapshot_data)


    async def store_event(self, envelope):
        if envelope.eventId is None:
            raise ValueError("Domain events require eventId")
        payload = envelope.payload
        event_type = "PaymentRefunded" if envelope.eventType == "RefundCompleted" else envelope.eventType
        logical_fields = {
            "BookingCreated": "bookingId",
            "FlightCreated": "flightId",
            "BookingCancelled": "bookingId",
            "BookingExpired": "bookingId",
            "PaymentCompleted": "paymentId",
            "PaymentRefunded": "paymentId",
            "TicketIssued": "bookingId",
        }
        identity = str(envelope.eventId)
        logical_id = payload.get(logical_fields.get(event_type, ""), identity)
        doc = {
            "_id": identity, "event_id": identity, "event_type": event_type,
            "business_key": f"{event_type}:{logical_id}", "payload": payload,
            "envelope": envelope.model_dump(mode="json", exclude_none=True),
            "occurred_at": utc_datetime(envelope.occurredAt),
            "date": utc_datetime(envelope.occurredAt).date().isoformat(),
            "booking_id": payload.get("bookingId"), "flight_id": payload.get("flightId"),
            "state": "pending", "received_at": datetime.now(timezone.utc),
        }
        if event_type in ("PaymentCompleted", "PaymentRefunded"):
            doc["route_state"] = "pending"
        try:
            await self.db["processed_events"].insert_one(doc)
            return doc
        except DuplicateKeyError:
            previous = await self.db["processed_events"].find_one({"$or": [
                {"_id": identity}, {"business_key": doc["business_key"]},
            ]})
            if previous is None or previous["event_type"] != doc["event_type"] or previous["payload"] != payload:
                raise ValueError("Event identity was reused with another payload")
            return previous

    async def next_projection_version(self):
        record = await self.db["processed_events"].find_one_and_update(
            {"_id": "projection_version"}, {"$inc": {"value": 1}},
            upsert=True, return_document=ReturnDocument.AFTER,
        )
        return record["value"]

    async def complete_event(self, identity):
        await self.db["processed_events"].update_one(
            {"_id": identity}, {"$set": {"state": "done", "projected_at": datetime.now(timezone.utc)}})

    async def pending_events(self):
        return await self.db["processed_events"].find({"state": "pending", "$or": [
            {"next_attempt_at": {"$exists": False}}, {"next_attempt_at": {"$lte": datetime.now(timezone.utc)}},
        ]}).sort("received_at", 1).limit(100).to_list(length=100)

    async def defer_event(self, identity):
        await self.db["processed_events"].update_one({"_id": identity, "state": "pending"}, {
            "$set": {"next_attempt_at": datetime.now(timezone.utc) + timedelta(seconds=30)},
            "$inc": {"attempts": 1},
        })

    async def booking_flight(self, booking_id):
        event = await self.db["processed_events"].find_one({
            "event_type": "BookingCreated", "booking_id": booking_id})
        return event["flight_id"] if event else None

    async def wake_booking_events(self, booking_id):
        await self.db["processed_events"].update_many({
            "event_type": {"$in": ["TicketIssued", "BookingCancelled", "BookingExpired", "PaymentRefunded"]},
            "booking_id": booking_id,
            "state": "pending",
        }, {"$unset": {"next_attempt_at": ""}})
        await self.db["processed_events"].update_many({
            "event_type": {"$in": ["PaymentCompleted", "PaymentRefunded"]}, "booking_id": booking_id, "route_state": {"$ne": "done"},
        }, {"$unset": {"next_route_attempt_at": ""}})

    async def flight_metadata(self, flight_id):
        return await self.flight_occupancy_col.find_one({"flight_id": flight_id})

    async def flight_dimensions(self, flight_id):
        return await self.db["flight_dimensions"].find_one({"flight_id": flight_id})

    async def save_flight_dimensions(self, flight_id, route_key, airline_code):
        await self.db["flight_dimensions"].update_one({"flight_id": flight_id}, {"$set": {
            "route_key": route_key, "airline_code": airline_code,
            "updated_at": datetime.now(timezone.utc),
        }}, upsert=True)

    async def attach_payment_dimensions(self, identity, route_key, airline_code):
        await self.db["processed_events"].update_one({"_id": identity}, {"$set": {
            "route_key": route_key, "airline_code": airline_code,
        }})

    async def projection_audit_data(self):
        events = [event async for event in self.db["processed_events"].find({"event_type": {"$exists": True}})]
        models = {}
        for collection in ("daily_revenue", "flight_occupancy", "route_popularity"):
            models[collection] = [row async for row in self.db[collection].find({})]
        return events, models

    async def pending_route_events(self):
        return await self.db["processed_events"].find({
            "event_type": {"$in": ["PaymentCompleted", "PaymentRefunded"]},
            "$and": [
                {"$or": [{"route_state": {"$ne": "done"}},
                         {"route_key": {"$exists": False}},
                         {"airline_code": {"$exists": False}}]},
                {"$or": [{"next_route_attempt_at": {"$exists": False}},
                         {"next_route_attempt_at": {"$lte": datetime.now(timezone.utc)}}]},
            ],
        }).sort("received_at", 1).limit(100).to_list(length=100)

    async def defer_route_event(self, identity):
        await self.db["processed_events"].update_one({"_id": identity}, {
            "$set": {"route_state": "pending",
                     "next_route_attempt_at": datetime.now(timezone.utc) + timedelta(seconds=30)},
            "$inc": {"route_attempts": 1},
        })

    async def complete_route_event(self, identity):
        await self.db["processed_events"].update_one({"_id": identity}, {
            "$set": {"route_state": "done", "route_projected_at": datetime.now(timezone.utc)},
            "$unset": {"next_route_attempt_at": ""},
        })

    async def attach_flight_route(self, flight_id, route_key):
        await self.flight_occupancy_col.update_one(
            {"flight_id": flight_id}, {"$set": {"route_key": route_key}})

    async def _initialize_projection(self, collection, identity, defaults):
        # Capture existing seeded/historical totals once; never erase them.
        setters = {key: {"$ifNull": ["$" + key, default]} for key, default in defaults.items()}
        try:
            await collection.update_one(identity, [{"$set": setters}], upsert=True)
        except DuplicateKeyError:
            await collection.update_one(identity, [{"$set": setters}])
        return await collection.find_one(identity)

    async def project_revenue(self, date, version):
        # ponytail: standalone Mongo recomputes a day's immutable ledger.
        # At high daily volume, replace this with replica-set transactions or checkpoints.
        col = self.daily_revenue_col
        baseline = await self._initialize_projection(col, {"date": date}, {
            "date": date, "baseline_revenue": {"$ifNull": ["$total_revenue", 0]},
            "baseline_bookings": {"$ifNull": ["$successful_bookings", 0]}, "projection_version": 0,
        })
        rows = await self.db["processed_events"].aggregate([
            {"$match": {"event_type": {"$in": ["PaymentCompleted", "PaymentRefunded"]}, "date": date}},
            {"$group": {
                "_id": None,
                "amount": {"$sum": {"$cond": [
                    {"$eq": ["$event_type", "PaymentCompleted"]},
                    {"$toDecimal": "$payload.amount"},
                    {"$multiply": [{"$toDecimal": "$payload.amount"}, -1]},
                ]}},
                "bookings": {"$sum": {"$cond": [
                    {"$eq": ["$event_type", "PaymentCompleted"]}, 1, -1
                ]}},
            }},
        ], maxTimeMS=settings.QUERY_TIMEOUT_MS).to_list(length=1)
        amount = money_string(rows[0]["amount"]) if rows else "0.00"
        total = Decimal(money_string(baseline["baseline_revenue"])) + Decimal(amount)
        await col.update_one({"date": date, "projection_version": {"$lt": version}}, {"$set": {
            "total_revenue": Decimal128(total),
            "successful_bookings": baseline["baseline_bookings"] + (rows[0]["bookings"] if rows else 0),
            "projection_version": version, "updated_at": datetime.now(timezone.utc),
        }})

    async def project_occupancy(self, flight_id, metadata, version):
        col = self.flight_occupancy_col
        baseline = await self._initialize_projection(col, {"flight_id": flight_id}, {
            "flight_id": flight_id, "baseline_sold_seats": {"$ifNull": ["$sold_seats", 0]},
            "projection_version": 0, "departure_time": metadata["departure_time"],
            "total_seats": metadata["total_seats"], "status": metadata["status"],
        })
        rows = await self.db["processed_events"].aggregate([
            {"$match": {"event_type": "BookingCreated", "flight_id": flight_id}},
            {"$lookup": {"from": "processed_events", "let": {"booking": "$booking_id"}, "pipeline": [
                {"$match": {
                    "event_type": {"$in": ["PaymentRefunded", "BookingCancelled", "BookingExpired"]},
                    "$expr": {"$eq": ["$booking_id", "$$booking"]},
                }},
            ], "as": "reversals"}},
            {"$match": {"reversals": {"$size": 0}}},
            {"$lookup": {"from": "processed_events", "let": {"booking": "$booking_id"}, "pipeline": [
                {"$match": {"event_type": "TicketIssued", "$expr": {"$eq": ["$booking_id", "$$booking"]}}},
            ], "as": "issued"}},
            {"$unwind": "$issued"}, {"$unwind": "$issued.payload.tickets"},
            {"$group": {"_id": "$issued.payload.tickets.ticketId"}}, {"$count": "sold"},
        ], maxTimeMS=settings.QUERY_TIMEOUT_MS).to_list(length=1)
        latest = await self.db["processed_events"].find_one({
            "flight_id": flight_id, "event_type": {"$in": ["FlightStatusChanged", "FlightDeparted", "FlightCompleted"]},
        }, sort=[("occurred_at", -1), ("event_id", -1)])
        status = baseline["status"]
        if latest:
            status = "COMPLETED" if latest["event_type"] == "FlightCompleted" else latest["payload"]["newStatus"]
        sold_seats = max(0, baseline["baseline_sold_seats"] + (rows[0]["sold"] if rows else 0))
        await col.update_one({"flight_id": flight_id, "projection_version": {"$lt": version}}, {"$set": {
            "sold_seats": sold_seats,
            "status": status, "projection_version": version, "updated_at": datetime.now(timezone.utc),
        }})

    async def project_route(self, route_key, version):
        col = self.route_popularity_col
        baseline = await self._initialize_projection(col, {"route_key": route_key}, {
            "route_key": route_key,
            "baseline_revenue": {"$ifNull": ["$total_revenue", 0]},
            "baseline_bookings": {"$ifNull": ["$bookings_count", 0]},
            "projection_version": 0,
        })
        # Same standalone-Mongo recovery/fencing strategy as daily revenue.
        rows = await self.flight_occupancy_col.aggregate([
            {"$match": {"route_key": route_key}},
            {"$lookup": {"from": "processed_events", "let": {"flight": "$flight_id"}, "pipeline": [
                {"$match": {"event_type": "BookingCreated", "$expr": {"$eq": ["$flight_id", "$$flight"]}}},
            ], "as": "booking"}},
            {"$unwind": "$booking"},
            {"$lookup": {"from": "processed_events", "let": {"booking": "$booking.booking_id"}, "pipeline": [
                {"$match": {
                    "event_type": {"$in": ["PaymentCompleted", "PaymentRefunded"]},
                    "$expr": {"$eq": ["$booking_id", "$$booking"]},
                }},
            ], "as": "payment"}},
            {"$unwind": "$payment"},
            {"$group": {
                "_id": None,
                "amount": {"$sum": {"$cond": [
                    {"$eq": ["$payment.event_type", "PaymentCompleted"]},
                    {"$toDecimal": "$payment.payload.amount"},
                    {"$multiply": [{"$toDecimal": "$payment.payload.amount"}, -1]},
                ]}},
                "bookings": {"$sum": {"$cond": [
                    {"$eq": ["$payment.event_type", "PaymentCompleted"]}, 1, -1
                ]}},
            }},
        ], maxTimeMS=settings.QUERY_TIMEOUT_MS).to_list(length=1)
        amount = Decimal(money_string(rows[0]["amount"])) if rows else Decimal(0)
        total = Decimal(money_string(baseline["baseline_revenue"])) + amount
        await col.update_one({"route_key": route_key, "projection_version": {"$lt": version}}, {"$set": {
            "total_revenue": Decimal128(total),
            "bookings_count": baseline["baseline_bookings"] + (rows[0]["bookings"] if rows else 0),
            "projection_version": version, "updated_at": datetime.now(timezone.utc),
        }})
