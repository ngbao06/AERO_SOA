import uuid
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import String, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.flight import FlightModel


class FlightRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, flight_id: str | uuid.UUID) -> Optional[FlightModel]:
        uid = uuid.UUID(str(flight_id)) if isinstance(flight_id, str) else flight_id
        stmt = select(FlightModel).where(FlightModel.id == uid, FlightModel.deleted_at.is_(None))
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
        dep_airport_id: uuid.UUID,
        arr_airport_id: uuid.UUID,
        departure_date: str,
        page: int = 1,
        limit: int = 20,
    ) -> Tuple[List[FlightModel], int]:
        offset = (page - 1) * limit
        start_dt = datetime.strptime(departure_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        end_dt = start_dt.replace(hour=23, minute=59, second=59)

        base_filter = [
            FlightModel.departure_airport_id == dep_airport_id,
            FlightModel.arrival_airport_id == arr_airport_id,
            FlightModel.departure_time >= start_dt,
            FlightModel.departure_time <= end_dt,
            cast(FlightModel.status, String).in_(["SCHEDULED", "DELAYED"]),
            FlightModel.deleted_at.is_(None),
        ]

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
        airline_id: str,
        plane_id: str,
        departure_airport_id: str,
        arrival_airport_id: str,
        departure_time: datetime,
        arrival_time: datetime,
        economy_price: float,
        business_price: float,
    ) -> FlightModel:
        flight = FlightModel(
            flight_number=flight_number,
            airline_id=uuid.UUID(airline_id),
            plane_id=uuid.UUID(plane_id),
            departure_airport_id=uuid.UUID(departure_airport_id),
            arrival_airport_id=uuid.UUID(arrival_airport_id),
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
