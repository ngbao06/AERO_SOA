import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.models.plane import PlaneModel


class PlaneRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, plane_id: str | uuid.UUID) -> Optional[PlaneModel]:
        uid = uuid.UUID(str(plane_id)) if isinstance(plane_id, str) else plane_id
        stmt = select(PlaneModel).where(PlaneModel.id == uid, PlaneModel.deleted_at.is_(None))
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(
        self,
        airline_id: str,
        registration_code: str,
        max_seats: int,
        cabin_layout: Dict[str, Any],
    ) -> PlaneModel:
        plane = PlaneModel(
            airline_id=uuid.UUID(str(airline_id)),
            registration_code=registration_code,
            max_seats=max_seats,
            cabin_layout=cabin_layout,
            status="ACTIVE",
        )
        self.session.add(plane)
        await self.session.flush()
        await self.session.refresh(plane)
        return plane

    async def list_planes(self, page: int = 1, limit: int = 20) -> Tuple[List[PlaneModel], int]:
        offset = (page - 1) * limit
        count_stmt = select(func.count(PlaneModel.id)).where(PlaneModel.deleted_at.is_(None))
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(PlaneModel)
            .where(PlaneModel.deleted_at.is_(None))
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total
