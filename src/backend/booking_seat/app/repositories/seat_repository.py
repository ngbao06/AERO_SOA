from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import and_, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.models.seat import SeatModel
from src.backend.shared.exceptions.base import AppException, ErrorCode


class SeatRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_seats_by_flight(self, flight_id: int) -> List[SeatModel]:
        stmt = select(SeatModel).where(
            SeatModel.flight_id == flight_id,
            SeatModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_seat_by_number(self, flight_id: int, seat_number: str) -> Optional[SeatModel]:
        stmt = select(SeatModel).where(
            SeatModel.flight_id == flight_id,
            SeatModel.seat_number == seat_number,
            SeatModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_or_create_seat(
        self,
        flight_id: int,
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
        seat_id: int,
        status: str,
        lock_token: Optional[str] = None,
        locked_until: Optional[datetime] = None,
        expected_version: Optional[int] = None,
        require_available: bool = False,
    ) -> Optional[SeatModel]:
        """
        Updates seat status with atomic optimistic concurrency control.
        Verifies expected_version and availability in a single atomic SQL statement.
        Raises 409 CONFLICT if rowcount != 1.
        """
        filters = [SeatModel.id == seat_id]
        if expected_version is not None:
            filters.append(SeatModel.version == expected_version)

        if require_available:
            now = datetime.now(timezone.utc)
            filters.append(
                or_(
                    SeatModel.status == "AVAILABLE",
                    and_(SeatModel.status == "LOCKED", SeatModel.locked_until <= now),
                )
            )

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
        rowcount = getattr(result, "rowcount", 1)
        if (expected_version is not None or require_available) and rowcount == 0:
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Optimistic lock conflict: Seat {seat_id} is no longer available or was modified concurrently.",
                status_code=409,
            )

        # Retrieve and return updated model
        stmt_get = select(SeatModel).where(SeatModel.id == seat_id)
        res_get = await self.session.execute(stmt_get)
        return res_get.scalars().first()

    async def get_by_id(self, seat_id: int) -> Optional[SeatModel]:
        stmt = select(SeatModel).where(SeatModel.id == seat_id, SeatModel.deleted_at.is_(None))
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def update_seat(self, seat: SeatModel) -> SeatModel:
        seat.updated_at = datetime.now(timezone.utc)
        self.session.add(seat)
        await self.session.flush()
        return seat
