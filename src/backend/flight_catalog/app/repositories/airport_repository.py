from typing import List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.airport import AirportModel


class AirportRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, airport_id: int) -> Optional[AirportModel]:
        try:
            entity_id = int(airport_id)
        except (TypeError, ValueError):
            return None
        stmt = select(AirportModel).where(
            AirportModel.id == entity_id, AirportModel.deleted_at.is_(None)
        )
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

    async def create(
        self, code: str, name: str, city: str, country: str, timezone: str
    ) -> AirportModel:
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

    async def list_airports(
        self,
        page: int = 1,
        limit: int = 20,
        keyword: Optional[str] = None,
        status: Optional[str] = None,
        include_deleted: bool = False,
    ) -> Tuple[List[AirportModel], int]:
        offset = (page - 1) * limit
        filters = []
        if not include_deleted:
            filters.append(AirportModel.deleted_at.is_(None))
        if status:
            filters.append(AirportModel.status == status.upper())
        if keyword:
            kw = f"%{keyword.strip().lower()}%"
            filters.append(
                func.lower(AirportModel.name).like(kw)
                | func.lower(AirportModel.iata_code).like(kw)
                | func.lower(AirportModel.icao_code).like(kw)
                | func.lower(AirportModel.city).like(kw)
            )

        count_stmt = select(func.count(AirportModel.id)).where(*filters)
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(AirportModel)
            .where(*filters)
            .order_by(AirportModel.name.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total
