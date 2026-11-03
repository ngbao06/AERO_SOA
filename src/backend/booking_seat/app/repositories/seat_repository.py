import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.models.seat import SeatModel
from src.backend.shared.exceptions.base import AppException, ErrorCode


class SeatRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_seats_by_flight(self, flight_id: uuid.UUID) -> List[SeatModel]:
        stmt = select(SeatModel).where(
            SeatModel.flight_id == flight_id,
            SeatModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_seat_by_number(
        self, flight_id: uuid.UUID, seat_number: str
    ) -> Optional[SeatModel]:
        stmt = select(SeatModel).where(
            SeatModel.flight_id == flight_id,
            SeatModel.seat_number == seat_number,
            SeatModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_or_create_seat(
        self,
        flight_id: uuid.UUID,
        seat_number: str,
        cabin_class: str = "ECONOMY",
    ) -> SeatModel:
        seat = await self.get_seat_by_number(flight_id, seat_number)
        if not seat:
            seat = SeatModel(
                flight_id=flight_id,
                seat_number=seat_number,
                cabin_class=cabin_class,
                status="AVAILABLE",
                version=0,
            )
            self.session.add(seat)
            await self.session.flush()
            await self.session.refresh(seat)
        return seat

    async def update_seat_status(
        self,
        seat_id: uuid.UUID,
        status: str,
        lock_token: Optional[uuid.UUID] = None,
        locked_until: Optional[datetime] = None,
        expected_version: Optional[int] = None,
    ) -> Optional[SeatModel]:
        """
        Updates seat status with optimistic concurrency control (version check).
        Raises 409 CONFLICT if expected_version does not match current DB version.
        """
        filters = [SeatModel.id == seat_id]
        if expected_version is not None:
            filters.append(SeatModel.version == expected_version)

        stmt = (
            update(SeatModel)
            .where(*filters)
            .values(
                status=status,
                lock_token=lock_token,
                locked_until=locked_until,
                version=SeatModel.version + 1,
                updated_at=datetime.now(timezone.utc),
            )
        )
        result = await self.session.execute(stmt)
        if expected_version is not None and getattr(result, "rowcount", 1) == 0:
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Optimistic lock conflict: Seat {seat_id} was modified concurrently.",
                status_code=409,
            )

        # Retrieve and return updated model
        stmt_get = select(SeatModel).where(SeatModel.id == seat_id)
        res_get = await self.session.execute(stmt_get)
        return res_get.scalars().first()
