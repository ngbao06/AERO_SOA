import uuid
from typing import List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.airport import AirportModel


class AirportRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, airport_id: str | uuid.UUID) -> Optional[AirportModel]:
        try:
            uid = uuid.UUID(str(airport_id))
        except ValueError:
            return None
        stmt = select(AirportModel).where(AirportModel.id == uid, AirportModel.deleted_at.is_(None))
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_code(self, code: str) -> Optional[AirportModel]:
        code = code.upper()
        stmt = select(AirportModel).where(
            (AirportModel.iata_code == code) | (AirportModel.icao_code == code),
            AirportModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(self, code: str, name: str, city: str, country: str, timezone: str) -> AirportModel:
        airport = AirportModel(
            iata_code=code.upper(),
            icao_code=f"VV{code.upper()[:2]}",
            name=name,
            city=city,
            country=country,
            timezone=timezone,
            status="ACTIVE",
        )
        self.session.add(airport)
        await self.session.flush()
        await self.session.refresh(airport)
        return airport

    async def list_airports(self, page: int = 1, limit: int = 20) -> Tuple[List[AirportModel], int]:
        offset = (page - 1) * limit
        count_stmt = select(func.count(AirportModel.id)).where(AirportModel.deleted_at.is_(None))
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(AirportModel)
            .where(AirportModel.deleted_at.is_(None))
            .order_by(AirportModel.name.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total
