from typing import Any, Dict

from pydantic import BaseModel, ConfigDict, Field


class FlightVerifyResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    flight_number: str = Field(..., alias="flightNumber")
    status: str
    departure_time: str = Field(..., alias="departureTime")
    economy_price: float = Field(..., alias="economyPrice")
    business_price: float = Field(..., alias="businessPrice")


class FlightSeatsSourceResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    plane_id: str = Field(..., alias="planeId")
    total_seats: int = Field(..., alias="totalSeats")
    cabin_layout: Dict[str, Any] = Field(..., alias="cabinLayout")
