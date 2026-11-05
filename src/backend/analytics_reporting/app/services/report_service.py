import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional

from motor.motor_asyncio import AsyncIOMotorDatabase

from src.backend.analytics_reporting.app.core.database import get_analytics_db
from src.backend.analytics_reporting.app.schemas.report import (
    DashboardMetrics,
    DashboardMetricsData,
    DashboardPeriod,
    LoadFactorReportData,
    RebuildSnapshotQueuedData,
    RebuildSnapshotRequest,
    ReportSnapshotItem,
    RevenueItem,
    RevenueReportData,
)


def _parse_iso_to_utc(iso_str: str) -> datetime:
    try:
        return datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
    except Exception:
        d_part = iso_str[:10]
        return datetime.strptime(d_part, "%Y-%m-%d").replace(tzinfo=timezone.utc)


class ReportService:
    def __init__(self, db: Optional[AsyncIOMotorDatabase] = None):
        self.db = db if db is not None else get_analytics_db()

    async def get_dashboard_metrics(self, from_date: str, to_date: str) -> DashboardMetricsData:
        total_rev = 0.0
        bookings = 0
        sold_seats = 0
        total_seats = 0

        d_from = from_date[:10]
        d_to = to_date[:10]

        if self.db is not None:
            pipeline: List[dict[str, Any]] = [
                {"$match": {"date": {"$gte": d_from, "$lte": d_to}}},
                {
                    "$group": {
                        "_id": None,
                        "total_revenue": {"$sum": "$total_revenue"},
                        "successful_bookings": {"$sum": "$successful_bookings"},
                        "sold_seats": {"$sum": "$sold_seats"},
                        "total_seats": {"$sum": "$total_seats"},
                    }
                },
            ]
            cursor = self.db.daily_revenue.aggregate(pipeline)
            res = await cursor.to_list(length=1)
            if res:
                total_rev = float(res[0].get("total_revenue", 0.0))
                bookings = int(res[0].get("successful_bookings", 0))
                sold_seats = int(res[0].get("sold_seats", 0))
                total_seats = int(res[0].get("total_seats", 0))

            if total_seats == 0:
                dt_from = _parse_iso_to_utc(from_date)
                dt_to = _parse_iso_to_utc(to_date)
                occ_cursor = self.db.flight_occupancy.find(
                    {"departure_time": {"$gte": dt_from, "$lte": dt_to}}
                )
                occs = await occ_cursor.to_list(length=500)
                if occs:
                    sold_seats = sum(o.get("sold_seats", 0) for o in occs)
                    total_seats = sum(o.get("total_seats", 0) for o in occs)

        lf = round(sold_seats / total_seats, 2) if total_seats > 0 else 0.0

        return DashboardMetricsData(
            period=DashboardPeriod(from_date=from_date, to_date=to_date),
            metrics=DashboardMetrics(
                totalRevenue=f"{total_rev:.2f}",
                successfulBookings=bookings,
                soldSeats=sold_seats,
                totalSeats=total_seats,
                loadFactor=lf,
            ),
        )

    async def get_revenue_report(
        self,
        group_by: str,
        from_date: str,
        to_date: str,
    ) -> RevenueReportData:
        items: List[RevenueItem] = []
        gb = group_by.lower()
        d_from = from_date[:10]
        d_to = to_date[:10]
        dt_from = _parse_iso_to_utc(from_date)
        dt_to = _parse_iso_to_utc(to_date)

        if self.db is not None:
            if gb == "day":
                cursor = self.db.daily_revenue.find({"date": {"$gte": d_from, "$lte": d_to}}).sort(
                    "date", 1
                )
                days = await cursor.to_list(length=100)
                for d in days:
                    items.append(
                        RevenueItem(
                            key=d.get("date", ""),
                            revenue=f"{float(d.get('total_revenue', 0.0)):.2f}",
                            bookingCount=int(d.get("successful_bookings", 0)),
                        )
                    )
            elif gb == "airline":
                query = {
                    "$or": [
                        {"date": {"$gte": d_from, "$lte": d_to}},
                        {"updated_at": {"$gte": dt_from, "$lte": dt_to}},
                    ]
                }
                cursor = self.db.airline_revenue.find(query)
                airlines = await cursor.to_list(length=100)
                for a in airlines:
                    airline_key = a.get("airline_name") or a.get("airline_code") or a.get("key") or ""
                    # Map code to friendly name if short code
                    code_to_name = {
                        "VN": "Vietnam Airlines (VN)",
                        "VJ": "VietJet Air (VJ)",
                        "QH": "Bamboo Airways (QH)",
                    }
                    display_name = code_to_name.get(airline_key, airline_key)
                    items.append(
                        RevenueItem(
                            key=display_name,
                            revenue=f"{float(a.get('total_revenue') or a.get('revenue', 0.0)):.2f}",
                            bookingCount=int(a.get("bookings_count") or a.get("booking_count") or a.get("bookingCount", 0)),
                        )
                    )
            elif gb == "route":
                query = {
                    "$or": [
                        {"updated_at": {"$gte": dt_from, "$lte": dt_to}},
                        {"date": {"$gte": d_from, "$lte": d_to}},
                    ]
                }
                cursor = self.db.route_popularity.find(query)
                routes = await cursor.to_list(length=100)
                for r in routes:
                    items.append(
                        RevenueItem(
                            key=r.get("route_key", ""),
                            revenue=f"{float(r.get('total_revenue', 0.0)):.2f}",
                            bookingCount=int(r.get("bookings_count", 0)),
                        )
                    )

        return RevenueReportData(
            groupBy=group_by,
            items=items,
            from_date=from_date,
            to_date=to_date,
        )

    async def get_load_factor_report(
        self,
        from_date: str,
        to_date: str,
        flight_id: Optional[int] = None,
    ) -> LoadFactorReportData:
        sold = 0
        total = 0
        if self.db is not None:
            query: dict[str, Any] = {}
            if flight_id:
                query["flight_id"] = flight_id
            dt_from = _parse_iso_to_utc(from_date)
            dt_to = _parse_iso_to_utc(to_date)
            query["departure_time"] = {"$gte": dt_from, "$lte": dt_to}

            cursor = self.db.flight_occupancy.find(query)
            occupancies = await cursor.to_list(length=500)

            if occupancies:
                sold = sum(o.get("sold_seats", 0) for o in occupancies)
                total = sum(o.get("total_seats", 0) for o in occupancies)

        lf = round(sold / total, 2) if total > 0 else 0.0
        return LoadFactorReportData(
            soldSeats=sold,
            totalSeats=total,
            loadFactor=lf,
            from_date=from_date,
            to_date=to_date,
            flightId=flight_id,
        )

    async def list_snapshots(
        self,
        snapshot_type: Optional[str] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        limit: int = 20,
    ) -> List[ReportSnapshotItem]:
        items: List[ReportSnapshotItem] = []
        if self.db is not None:
            query: dict[str, Any] = {}
            if snapshot_type:
                query["snapshot_type"] = snapshot_type
            if from_date and to_date:
                dt_from = _parse_iso_to_utc(from_date)
                dt_to = _parse_iso_to_utc(to_date)
                query["period_start"] = {"$gte": dt_from, "$lte": dt_to}
            cursor = self.db.report_snapshots.find(query).limit(limit)
            docs = await cursor.to_list(length=limit)
            for d in docs:
                p_start = d.get("period_start")
                p_end = d.get("period_end")
                gen_at = d.get("generated_at")
                items.append(
                    ReportSnapshotItem(
                        snapshotType=str(d.get("snapshot_type", "DAILY")),
                        periodStart=p_start.isoformat()
                        if hasattr(p_start, "isoformat")
                        else str(p_start or "2026-01-01T00:00:00Z"),
                        periodEnd=p_end.isoformat()
                        if hasattr(p_end, "isoformat")
                        else str(p_end or "2026-01-02T00:00:00Z"),
                        generatedAt=gen_at.isoformat()
                        if hasattr(gen_at, "isoformat")
                        else str(gen_at or datetime.now(timezone.utc).isoformat()),
                        metrics=d.get("metrics", {}),
                    )
                )
        return items

    async def rebuild_snapshots(self, req: RebuildSnapshotRequest) -> RebuildSnapshotQueuedData:
        return RebuildSnapshotQueuedData(
            jobId=f"job_{uuid.uuid4().hex[:8]}",
            status="QUEUED",
        )
