from typing import Any, Dict, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from src.backend.shared.public_id import AirlineId, AirportId, FlightId, PlaneId


class FlightCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_number: str = Field(..., alias="flightNumber", example="VN123")
    airline_id: AirlineId = Field(..., alias="airlineId")
    plane_id: PlaneId = Field(..., alias="planeId")
    departure_airport_id: AirportId = Field(..., alias="departureAirportId")
    arrival_airport_id: AirportId = Field(..., alias="arrivalAirportId")
    departure_time: str = Field(..., alias="departureTime", example="2026-10-24T06:00:00Z")
    arrival_time: str = Field(..., alias="arrivalTime", example="2026-10-24T08:15:00Z")
    economy_price: float = Field(
        ...,
        validation_alias=AliasChoices("basePriceEconomy", "economyPrice"),
        serialization_alias="basePriceEconomy",
        ge=0,
        example=1500000,
    )
    business_price: float = Field(
        ...,
        validation_alias=AliasChoices("basePriceBusiness", "businessPrice"),
        serialization_alias="basePriceBusiness",
        ge=0,
        example=3500000,
    )


class FlightUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    plane_id: Optional[PlaneId] = Field(None, alias="planeId")
    departure_time: Optional[str] = Field(None, alias="departureTime")
    arrival_time: Optional[str] = Field(None, alias="arrivalTime")
    economy_price: Optional[float] = Field(
        None,
        validation_alias=AliasChoices("basePriceEconomy", "economyPrice"),
        serialization_alias="basePriceEconomy",
    )
    business_price: Optional[float] = Field(
        None,
        validation_alias=AliasChoices("basePriceBusiness", "businessPrice"),
        serialization_alias="basePriceBusiness",
    )


class FlightStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="DELAYED")


class CabinAvailability(BaseModel):
    total: int = 144
    available: int = 144


class FlightAvailabilityData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    flight_number: str = Field(..., alias="flightNumber")
    status: str
    total_seats: int = Field(..., alias="totalSeats")
    available_seats: int = Field(..., alias="availableSeats")
    economy: CabinAvailability = CabinAvailability()
    business: CabinAvailability = CabinAvailability(total=36, available=36)


class FlightDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: FlightId = Field(..., alias="id")
    flight_id: FlightId = Field(..., alias="flightId")
    flight_number: str = Field(..., alias="flightNumber")
    airline_id: AirlineId = Field(..., alias="airlineId")
    plane_id: PlaneId = Field(..., alias="planeId")
    departure_airport_id: Optional[AirportId] = Field(None, alias="departureAirportId")
    arrival_airport_id: Optional[AirportId] = Field(None, alias="arrivalAirportId")
    departure_airport_code: str = Field(..., alias="departureAirportCode")
    arrival_airport_code: str = Field(..., alias="arrivalAirportCode")
    departure_time: str = Field(..., alias="departureTime")
    arrival_time: str = Field(..., alias="arrivalTime")
    status: str
    economy_price: float = Field(..., alias="economyPrice")
    business_price: float = Field(..., alias="businessPrice")
    base_price_economy: Optional[float] = Field(None, alias="basePriceEconomy")
    base_price_business: Optional[float] = Field(None, alias="basePriceBusiness")
    available_seats: Optional[int] = Field(None, alias="availableSeats")


class FlightSearchResultItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[FlightId] = None
    flight_id: FlightId = Field(..., alias="flightId")
    flight_number: str = Field(..., alias="flightNumber")
    airline_name: str = Field(..., alias="airlineName")
    airline_logo: Optional[str] = Field(None, alias="airlineLogo")
    departure_airport: str = Field(..., alias="departureAirport")
    arrival_airport: str = Field(..., alias="arrivalAirport")
    departure_time: str = Field(..., alias="departureTime")
    arrival_time: str = Field(..., alias="arrivalTime")
    economy_price: float = Field(..., alias="economyPrice")
    business_price: float = Field(..., alias="businessPrice")
    status: str
    airline: Optional[Dict[str, Any]] = None
    departure: Optional[Dict[str, Any]] = None
    arrival: Optional[Dict[str, Any]] = None
    prices: Optional[Dict[str, Any]] = None
