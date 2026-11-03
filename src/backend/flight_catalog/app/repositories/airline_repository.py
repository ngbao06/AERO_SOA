import uuid
from typing import List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.airline import AirlineModel


class AirlineRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, airline_id: str | uuid.UUID) -> Optional[AirlineModel]:
        try:
            uid = uuid.UUID(str(airline_id))
        except ValueError:
            return None
        stmt = select(AirlineModel).where(AirlineModel.id == uid, AirlineModel.deleted_at.is_(None))
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_code(self, code: str) -> Optional[AirlineModel]:
        stmt = select(AirlineModel).where(
            AirlineModel.code == code.upper(),
            AirlineModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(self, code: str, name: str, country: str = "Vietnam") -> AirlineModel:
        airline = AirlineModel(
            code=code.upper(),
            name=name,
            country=country,
            status="ACTIVE",
        )
        self.session.add(airline)
        await self.session.flush()
        await self.session.refresh(airline)
        return airline

    async def list_airlines(self, page: int = 1, limit: int = 20) -> Tuple[List[AirlineModel], int]:
        offset = (page - 1) * limit
        count_stmt = select(func.count(AirlineModel.id)).where(AirlineModel.deleted_at.is_(None))
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(AirlineModel)
            .where(AirlineModel.deleted_at.is_(None))
            .order_by(AirlineModel.name.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total
