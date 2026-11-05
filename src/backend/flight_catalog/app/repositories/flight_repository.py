from datetime import datetime, timezone, timedelta
from typing import List, Optional, Tuple

from sqlalchemy import String, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.flight import FlightModel


class FlightRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, flight_id: int) -> Optional[FlightModel]:
        stmt = select(FlightModel).where(
            FlightModel.id == int(flight_id), FlightModel.deleted_at.is_(None)
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def list_flights(
        self,
        page: int = 1,
        limit: int = 20,
        keyword: Optional[str] = None,
        status: Optional[str] = None,
        include_deleted: bool = False,
    ) -> Tuple[List[FlightModel], int]:
        offset = (page - 1) * limit
        filters = []
        if not include_deleted:
            filters.append(FlightModel.deleted_at.is_(None))
        if status:
            filters.append(cast(FlightModel.status, String) == status.upper())
        if keyword:
            kw = f"%{keyword.strip().lower()}%"
            filters.append(func.lower(FlightModel.flight_number).like(kw))

        count_stmt = select(func.count(FlightModel.id)).where(*filters)
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(FlightModel)
            .where(*filters)
            .order_by(FlightModel.departure_time.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total

    async def search_flights(
        self,
        dep_airport_id: Optional[int] = None,
        arr_airport_id: Optional[int] = None,
        departure_date: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Tuple[List[FlightModel], int]:
        offset = (page - 1) * limit
        base_filter = [
            cast(FlightModel.status, String).in_(["SCHEDULED", "DELAYED"]),
            FlightModel.deleted_at.is_(None),
        ]
        if dep_airport_id is not None:
            base_filter.append(FlightModel.departure_airport_id == dep_airport_id)
        if arr_airport_id is not None:
            base_filter.append(FlightModel.arrival_airport_id == arr_airport_id)
        if departure_date:
            start_dt = datetime.strptime(departure_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            end_dt = start_dt.replace(hour=23, minute=59, second=59)
            base_filter.append(FlightModel.departure_time >= start_dt)
            base_filter.append(FlightModel.departure_time <= end_dt)
        else:
            base_filter.append(FlightModel.departure_time >= datetime.now(timezone.utc) - timedelta(hours=2))

        count_stmt = select(func.count(FlightModel.id)).where(*base_filter)
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(FlightModel)
            .where(*base_filter)
            .order_by(FlightModel.departure_time.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total

    async def create(
        self,
        flight_number: str,
        airline_id: int,
        plane_id: int,
        departure_airport_id: int,
        arrival_airport_id: int,
        departure_time: datetime,
        arrival_time: datetime,
        economy_price: float,
        business_price: float,
    ) -> FlightModel:
        flight = FlightModel(
            flight_number=flight_number,
            airline_id=int(airline_id),
            plane_id=int(plane_id),
            departure_airport_id=int(departure_airport_id),
            arrival_airport_id=int(arrival_airport_id),
            departure_time=departure_time,
            arrival_time=arrival_time,
            base_price_economy=economy_price,
            base_price_business=business_price,
            status="SCHEDULED",
        )
        self.session.add(flight)
        await self.session.flush()
        await self.session.refresh(flight)
        return flight
