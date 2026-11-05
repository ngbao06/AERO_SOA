from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.cache import (
    get_cached_search,
    invalidate_flight_search_cache,
    set_cached_search,
)
from src.backend.flight_catalog.app.repositories.airline_repository import AirlineRepository
from src.backend.flight_catalog.app.repositories.airport_repository import AirportRepository
from src.backend.flight_catalog.app.repositories.flight_repository import FlightRepository
from src.backend.flight_catalog.app.repositories.plane_repository import PlaneRepository
from src.backend.flight_catalog.app.schemas.flight import (
    CabinAvailability,
    FlightAvailabilityData,
    FlightCreateRequest,
    FlightDetailResponseData,
    FlightSearchResultItem,
    FlightStatusUpdateRequest,
    FlightUpdateRequest,
)
from src.backend.flight_catalog.app.schemas.internal import (
    FlightSeatsSourceResponseData,
    FlightVerifyResponseData,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class FlightService:
    def __init__(self, session: Optional[AsyncSession] = None, db: Optional[AsyncSession] = None):
        sess = session or db
        if sess is None:
            raise ValueError("AsyncSession must be provided to FlightService")
        self.session = sess
        self.flight_repo = FlightRepository(sess)
        self.airport_repo = AirportRepository(sess)
        self.airline_repo = AirlineRepository(sess)
        self.plane_repo = PlaneRepository(sess)

    async def search_flights(
        self,
        dep_code: Optional[str] = None,
        arr_code: Optional[str] = None,
        departure_date: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Tuple[List[FlightSearchResultItem], int]:
        cache_key = f"{dep_code or 'ALL'}:{arr_code or 'ALL'}:{departure_date or 'ALL'}:{page}:{limit}"
        cached = await get_cached_search(cache_key)
        if cached:
            items = [FlightSearchResultItem(**item) for item in cached.get("items", [])]
            return items, cached.get("total", len(items))

        dep_airport = await self.airport_repo.get_by_code(dep_code) if dep_code else None
        arr_airport = await self.airport_repo.get_by_code(arr_code) if arr_code else None

        if dep_code and not dep_airport:
            return [], 0
        if arr_code and not arr_airport:
            return [], 0

        flights, total = await self.flight_repo.search_flights(
            dep_airport_id=dep_airport.id if dep_airport else None,
            arr_airport_id=arr_airport.id if arr_airport else None,
            departure_date=departure_date,
            page=page,
            limit=limit,
        )

        items = []
        for f in flights:
            airline_name = f.airline.name if f.airline else ""
            airline_logo = (
                f"https://cdn.aero.vn/logos/{f.airline.code.lower()}.png"
                if f.airline and f.airline.code
                else "https://cdn.aero.vn/logos/default.png"
            )
            dep_iata = f.departure_airport.iata_code if f.departure_airport else (dep_airport.iata_code if dep_airport else "")
            arr_iata = f.arrival_airport.iata_code if f.arrival_airport else (arr_airport.iata_code if arr_airport else "")
            items.append(
                FlightSearchResultItem(
                    id=f"FLT-{f.id:04d}",
                    flightId=f"FLT-{f.id:04d}",
                    flightNumber=f.flight_number,
                    airlineName=airline_name,
                    airlineLogo=airline_logo,
                    departureAirport=dep_iata,
                    arrivalAirport=arr_iata,
                    departureTime=f.departure_time.isoformat(),
                    arrivalTime=f.arrival_time.isoformat(),
                    economyPrice=float(f.base_price_economy),
                    businessPrice=float(f.base_price_business),
                    status=f.status,
                    airline={
                        "id": f"AIR-{f.airline.id:04d}" if f.airline else "",
                        "code": f.airline.code if f.airline else "",
                        "name": airline_name,
                    } if f.airline else None,
                    departure={
                        "airportId": f"APT-{f.departure_airport.id:04d}" if f.departure_airport else "",
                        "iataCode": dep_iata,
                        "city": f.departure_airport.city if f.departure_airport else "",
                        "time": f.departure_time.isoformat(),
                    } if f.departure_airport else None,
                    arrival={
                        "airportId": f"APT-{f.arrival_airport.id:04d}" if f.arrival_airport else "",
                        "iataCode": arr_iata,
                        "city": f.arrival_airport.city if f.arrival_airport else "",
                        "time": f.arrival_time.isoformat(),
                    } if f.arrival_airport else None,
                    prices={
                        "economy": float(f.base_price_economy),
                        "business": float(f.base_price_business),
                    },
                )
            )

        # Cache in Redis with 90s TTL
        await set_cached_search(
            cache_key,
            {"items": [i.model_dump(by_alias=True) for i in items], "total": total},
            ttl=90,
        )
        return items, total

    async def get_flight_detail(self, flight_id: int) -> FlightDetailResponseData:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight with ID {flight_id} was not found.",
                status_code=404,
            )

        dep_code = flight.departure_airport.iata_code if flight.departure_airport else ""
        arr_code = flight.arrival_airport.iata_code if flight.arrival_airport else ""
        avail_seats = flight.plane.max_seats if flight.plane else 0

        return FlightDetailResponseData(
            id=str(flight.id),
            flightId=str(flight.id),
            flightNumber=flight.flight_number,
            airlineId=str(flight.airline_id),
            planeId=str(flight.plane_id),
            departureAirportCode=dep_code,
            arrivalAirportCode=arr_code,
            departureTime=flight.departure_time.isoformat(),
            arrivalTime=flight.arrival_time.isoformat(),
            status=flight.status,
            economyPrice=float(flight.base_price_economy),
            businessPrice=float(flight.base_price_business),
            basePriceEconomy=float(flight.base_price_economy),
            basePriceBusiness=float(flight.base_price_business),
            availableSeats=avail_seats,
        )

    VALID_STATUS_TRANSITIONS = {
        "SCHEDULED": {"DELAYED", "BOARDING", "CANCELLED"},
        "DELAYED": {"SCHEDULED", "BOARDING", "CANCELLED"},
        "BOARDING": {"DEPARTED", "CANCELLED"},
        "DEPARTED": {"ARRIVED", "CANCELLED"},
        "ARRIVED": set(),
        "CANCELLED": set(),
    }

    async def create_flight(self, req: FlightCreateRequest) -> FlightDetailResponseData:
        if str(req.departure_airport_id) == str(req.arrival_airport_id):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Departure airport must be different from arrival airport.",
                status_code=400,
            )

        # Validate existence of airports
        dep_airport = await self.airport_repo.get_by_id(req.departure_airport_id)
        if not dep_airport:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Departure airport {req.departure_airport_id} not found.",
                status_code=404,
            )
        if dep_airport.status != "ACTIVE":
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Departure airport {dep_airport.iata_code} is not active (status: {dep_airport.status}).",
                status_code=400,
            )

        arr_airport = await self.airport_repo.get_by_id(req.arrival_airport_id)
        if not arr_airport:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Arrival airport {req.arrival_airport_id} not found.",
                status_code=404,
            )
        if arr_airport.status != "ACTIVE":
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Arrival airport {arr_airport.iata_code} is not active (status: {arr_airport.status}).",
                status_code=400,
            )

        # Validate existence of plane
        plane = await self.plane_repo.get_by_id(req.plane_id)
        if not plane:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Plane {req.plane_id} not found.",
                status_code=404,
            )
        if plane.status != "ACTIVE":
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Plane {plane.registration_code} is not active (status: {plane.status}).",
                status_code=400,
            )
        if not plane.cabin_layout or not isinstance(plane.cabin_layout, dict):
            raise AppException(
                code=ErrorCode.CABIN_LAYOUT_INVALID,
                message=f"Plane {plane.registration_code} has invalid or missing cabin layout.",
                status_code=400,
            )

        # Validate existence of airline
        airline = await self.airline_repo.get_by_id(req.airline_id)
        if not airline:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Airline {req.airline_id} not found.",
                status_code=404,
            )
        if airline.status != "ACTIVE":
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Airline {airline.code} is not active (status: {airline.status}).",
                status_code=400,
            )

        dep_dt = datetime.fromisoformat(req.departure_time.replace("Z", "+00:00"))
        arr_dt = datetime.fromisoformat(req.arrival_time.replace("Z", "+00:00"))
        if dep_dt >= arr_dt:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Departure time must be before arrival time.",
                status_code=400,
            )
        if req.economy_price < 0 or req.business_price < 0:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Flight prices must be non-negative.",
                status_code=400,
            )

        flight = await self.flight_repo.create(
            flight_number=req.flight_number,
            airline_id=req.airline_id,
            plane_id=req.plane_id,
            departure_airport_id=req.departure_airport_id,
            arrival_airport_id=req.arrival_airport_id,
            departure_time=dep_dt,
            arrival_time=arr_dt,
            economy_price=req.economy_price,
            business_price=req.business_price,
        )
        await invalidate_flight_search_cache()

        return FlightDetailResponseData(
            id=str(flight.id),
            flightId=str(flight.id),
            flightNumber=flight.flight_number,
            airlineId=str(flight.airline_id),
            planeId=str(flight.plane_id),
            departureAirportId=str(flight.departure_airport_id),
            arrivalAirportId=str(flight.arrival_airport_id),
            departureAirportCode=dep_airport.iata_code,
            arrivalAirportCode=arr_airport.iata_code,
            departureTime=flight.departure_time.isoformat(),
            arrivalTime=flight.arrival_time.isoformat(),
            status=flight.status,
            economyPrice=float(flight.base_price_economy),
            businessPrice=float(flight.base_price_business),
            basePriceEconomy=float(flight.base_price_economy),
            basePriceBusiness=float(flight.base_price_business),
            availableSeats=plane.max_seats,
        )

    async def update_flight(
        self, flight_id: int, req: Optional[FlightUpdateRequest]
    ) -> FlightDetailResponseData:
        if not req or all(
            getattr(req, f) is None
            for f in [
                "plane_id",
                "departure_time",
                "arrival_time",
                "economy_price",
                "business_price",
            ]
        ):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="At least one field must be provided in the update payload.",
                status_code=400,
            )

        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight with ID {flight_id} was not found.",
                status_code=404,
            )

        if req.plane_id:
            plane = await self.plane_repo.get_by_id(req.plane_id)
            if not plane:
                raise AppException(
                    code=ErrorCode.NOT_FOUND,
                    message=f"Plane {req.plane_id} not found.",
                    status_code=404,
                )
            flight.plane_id = req.plane_id

        dep_dt = (
            datetime.fromisoformat(req.departure_time.replace("Z", "+00:00"))
            if req.departure_time
            else flight.departure_time
        )
        arr_dt = (
            datetime.fromisoformat(req.arrival_time.replace("Z", "+00:00"))
            if req.arrival_time
            else flight.arrival_time
        )
        if dep_dt >= arr_dt:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Departure time must be before arrival time.",
                status_code=400,
            )
        if req.departure_time:
            flight.departure_time = dep_dt
        if req.arrival_time:
            flight.arrival_time = arr_dt

        if req.economy_price is not None:
            if req.economy_price < 0:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="Economy price must be non-negative.",
                    status_code=400,
                )
            flight.base_price_economy = req.economy_price

        if req.business_price is not None:
            if req.business_price < 0:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="Business price must be non-negative.",
                    status_code=400,
                )
            flight.base_price_business = req.business_price

        await self.session.flush()
        await invalidate_flight_search_cache()
        return await self.get_flight_detail(flight_id)

    async def update_flight_status(
        self, flight_id: int, req: Optional[FlightStatusUpdateRequest]
    ) -> FlightDetailResponseData:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight with ID {flight_id} was not found.",
                status_code=404,
            )
        if req and req.status:
            new_status = req.status.upper()
            curr_status = str(flight.status).upper()
            if new_status != curr_status:
                allowed = self.VALID_STATUS_TRANSITIONS.get(curr_status, set())
                if new_status not in allowed:
                    raise AppException(
                        code=ErrorCode.INVALID_STATUS_TRANSITION,
                        message=f"Cannot transition flight from {curr_status} to {new_status}.",
                        status_code=409,
                    )
                flight.status = new_status
        await self.session.flush()
        await invalidate_flight_search_cache()
        return await self.get_flight_detail(flight_id)

    async def delete_flight(self, flight_id: int) -> None:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight with ID {flight_id} was not found.",
                status_code=404,
            )
        flight.deleted_at = datetime.now(timezone.utc)
        flight.status = "CANCELLED"
        await self.session.flush()
        await invalidate_flight_search_cache()

    async def get_flight_availability(self, flight_id: int) -> FlightAvailabilityData:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight {flight_id} not found.",
                status_code=404,
            )
        plane = flight.plane or await self.plane_repo.get_by_id(flight.plane_id)
        total_seats = plane.max_seats if plane else 180

        return FlightAvailabilityData(
            flightId=flight_id,
            flightNumber=flight.flight_number,
            status=flight.status,
            totalSeats=total_seats,
            availableSeats=total_seats,
            economy=CabinAvailability(
                total=max(0, total_seats - 36), available=max(0, total_seats - 36)
            ),
            business=CabinAvailability(total=min(total_seats, 36), available=min(total_seats, 36)),
        )

    async def verify_flight_internal(self, flight_id: int) -> FlightVerifyResponseData:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight {flight_id} not found.",
                status_code=404,
            )
        return FlightVerifyResponseData(
            flightId=str(flight.id),
            flightNumber=flight.flight_number,
            status=flight.status,
            departureTime=flight.departure_time.isoformat(),
            economyPrice=float(flight.base_price_economy),
            businessPrice=float(flight.base_price_business),
        )

    async def get_seats_source_internal(self, flight_id: int) -> FlightSeatsSourceResponseData:
        flight = await self.flight_repo.get_by_id(flight_id)
        if not flight:
            raise AppException(
                code=ErrorCode.FLIGHT_NOT_FOUND,
                message=f"Flight {flight_id} not found.",
                status_code=404,
            )
        plane = flight.plane or await self.plane_repo.get_by_id(flight.plane_id)
        if not plane or not plane.cabin_layout:
            raise AppException(
                code=ErrorCode.CABIN_LAYOUT_INVALID,
                message=f"Cabin layout for flight {flight_id} (plane {flight.plane_id}) is missing or invalid.",
                status_code=400,
            )
        return FlightSeatsSourceResponseData(
            flightId=flight_id,
            planeId=str(plane.id),
            totalSeats=plane.max_seats,
            cabinLayout=plane.cabin_layout,
        )
