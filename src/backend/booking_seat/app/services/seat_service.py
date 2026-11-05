from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.clients.flight_client import FlightCatalogClient
from src.backend.booking_seat.app.core.redis_lock import (
    acquire_seat_locks,
    get_redis_client,
    release_lock_by_id,
    release_seat_lock,
)
from src.backend.booking_seat.app.repositories.seat_repository import SeatRepository
from src.backend.booking_seat.app.schemas.seat import (
    LockedSeatInfo,
    SeatItemData,
    SeatLockResponseData,
    SeatMapResponseData,
)
from src.backend.booking_seat.app.utils.cabin_layout import get_seat_cabin_class, parse_cabin_layout
from src.backend.shared.exceptions.base import AppException, ErrorCode

determine_cabin_class = get_seat_cabin_class


class SeatService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.seat_repo = SeatRepository(session)
        self.flight_client = FlightCatalogClient()

    async def get_flight_seats(self, flight_id: int) -> SeatMapResponseData:
        source = await self.flight_client.get_seats_source(flight_id)
        flight_verify = await self.flight_client.verify_flight(flight_id)

        raw_economy = flight_verify.get("economyPrice")
        raw_business = flight_verify.get("businessPrice")
        if raw_economy is None or raw_business is None:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Pricing information missing for flight {flight_id}",
                status_code=404,
            )
        economy_price = float(raw_economy)
        business_price = float(raw_business)

        flight_entity_id = int(flight_id)
        seats_db = await self.seat_repo.get_seats_by_flight(flight_entity_id)
        db_seats = {s.seat_number: s for s in seats_db}

        # Check Redis active locks
        r = get_redis_client()
        seats_list: List[SeatItemData] = []
        raw_sections = source.get("cabinLayout", {}).get("sections", [])
        if isinstance(raw_sections, list):
            sections = raw_sections
        else:
            sections = []

        current_row_offset = 1
        for section in sections:
            cabin_class = str(section.get("cabinClass") or section.get("class") or "ECONOMY").upper()
            price = business_price if cabin_class in ("BUSINESS", "FIRST") else economy_price
            
            raw_rows = section.get("rows", [])
            if isinstance(raw_rows, int):
                row_list = list(range(current_row_offset, current_row_offset + raw_rows))
                current_row_offset += raw_rows
            elif isinstance(raw_rows, list):
                row_list = raw_rows
                if row_list and max(row_list) >= current_row_offset:
                    current_row_offset = max(row_list) + 1
            else:
                row_list = []

            raw_cols = section.get("seatsPerRow") or section.get("columns", [])
            if isinstance(raw_cols, int):
                col_list = [chr(65 + i) for i in range(raw_cols)]
            elif isinstance(raw_cols, list):
                col_list = [str(c).strip().upper() for c in raw_cols]
            else:
                col_list = []

            for row in row_list:
                for letter in col_list:
                    seat_num = f"{row}{letter}"
                    status = "AVAILABLE"

                    if seat_num in db_seats:
                        db_seat = db_seats[seat_num]
                        if db_seat.status in ("SOLD", "BLOCKED"):
                            status = db_seat.status
                        elif db_seat.status == "LOCKED":
                            if db_seat.locked_until and db_seat.locked_until > datetime.now(
                                timezone.utc
                            ):
                                status = "LOCKED"

                    if status == "AVAILABLE":
                        redis_key = f"lock:seat:{flight_id}:{seat_num}"
                        if await r.get(redis_key):
                            status = "LOCKED"

                    seats_list.append(
                        SeatItemData(
                            seatNumber=seat_num,
                            cabinClass=cabin_class,
                            status=status,
                            price=price,
                        )
                    )

        return SeatMapResponseData(
            flightId=flight_id,
            totalSeats=len(seats_list),
            seats=seats_list,
            items=seats_list,
            cabinLayout=source.get("cabinLayout"),
        )

    async def lock_seats(
        self,
        flight_id: int,
        seat_numbers: List[str],
        user_id: Optional[str] = None,
    ) -> SeatLockResponseData:
        ttl = 300
        flight_entity_id = int(flight_id)

        source = await self.flight_client.get_seats_source(flight_id)
        cabin_layout = source.get("cabinLayout")

        # Validate that cabin layout exists and each seat_number is in aircraft cabin layout
        parse_cabin_layout(cabin_layout)
        for sn in seat_numbers:
            get_seat_cabin_class(sn, cabin_layout)

        # Check DB persistent status: cannot lock if already SOLD or BLOCKED
        for sn in seat_numbers:
            existing = await self.seat_repo.get_seat_by_number(flight_entity_id, sn)
            if existing and existing.status in ("SOLD", "BLOCKED"):
                raise AppException(
                    code=ErrorCode.SEAT_ALREADY_LOCKED,
                    message=f"Seat {sn} on flight {flight_id} is already {existing.status}.",
                    status_code=409,
                )

        lock_token = await acquire_seat_locks(flight_id, seat_numbers, ttl=ttl, user_id=user_id)
        expires_at = (datetime.now(timezone.utc) + timedelta(seconds=ttl)).isoformat()

        try:
            until_dt = datetime.now(timezone.utc) + timedelta(seconds=ttl)
            for sn in seat_numbers:
                cabin_class = determine_cabin_class(sn, cabin_layout)
                seat = await self.seat_repo.get_or_create_seat(
                    flight_entity_id, sn, cabin_class=cabin_class
                )
                await self.seat_repo.update_seat_status(
                    seat_id=seat.id,
                    status="LOCKED",
                    lock_token=lock_token,
                    locked_until=until_dt,
                    expected_version=seat.version,
                    require_available=True,
                )
        except Exception as exc:
            # Compensation: release acquired Redis locks on DB failure
            await release_lock_by_id(lock_token, user_id=user_id)
            raise exc

        locked_infos = [
            LockedSeatInfo(
                seatNumber=sn,
                lockToken=lock_token,
                expiresAt=expires_at,
            )
            for sn in seat_numbers
        ]

        return SeatLockResponseData(
            lockId=lock_token,
            flightId=flight_id,
            seatNumbers=seat_numbers,
            expiresAt=expires_at,
            lockedSeats=locked_infos,
            ttlSeconds=ttl,
        )

    async def release_lock_by_id(self, lock_id: str, user_id: Optional[str] = None) -> bool:
        released_info = await release_lock_by_id(lock_id, user_id=user_id)
        flight_id_str = released_info.get("flightId")
        seat_numbers = released_info.get("seatNumbers", [])

        if flight_id_str and seat_numbers:
            flight_entity_id = int(flight_id_str)
            for sn in seat_numbers:
                seat = await self.seat_repo.get_seat_by_number(flight_entity_id, sn)
                if seat:
                    await self.seat_repo.update_seat_status(
                        seat_id=seat.id,
                        status="AVAILABLE",
                        lock_token=None,
                        locked_until=None,
                        expected_version=seat.version,
                    )
        return True

    async def release_seat(self, flight_id: int, seat_number: str, lock_token: str) -> bool:
        released = await release_seat_lock(flight_id, seat_number, lock_token)
        if not released:
            raise AppException(
                code=ErrorCode.FORBIDDEN,
                message=f"Failed to release seat {seat_number}: invalid or expired lock token.",
                status_code=403,
            )

        flight_entity_id = int(flight_id)
        seat = await self.seat_repo.get_seat_by_number(flight_entity_id, seat_number)
        if seat and str(seat.lock_token) == lock_token:
            await self.seat_repo.update_seat_status(
                seat_id=seat.id,
                status="AVAILABLE",
                lock_token=None,
                locked_until=None,
                expected_version=seat.version,
            )
        return True
