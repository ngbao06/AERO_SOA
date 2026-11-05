import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.shared.public_id import (
    AirlineId,
    AirportId,
    BookingId,
    FlightId,
    PaymentId,
    PlaneId,
    SeatId,
    TicketId,
    TierRuleId,
    UserId,
    VoucherId,
    parse_public_id,
)


class PublicIdPayload(BaseModel):
    flight_id: FlightId
    booking_id: BookingId


def test_public_ids_parse_to_integer_and_serialize_with_entity_prefix():
    payload = PublicIdPayload(flight_id="FLT-0007", booking_id="BKG-0012")

    assert payload.flight_id == 7
    assert payload.booking_id == 12
    assert payload.model_dump(mode="json") == {
        "flight_id": "FLT-0007",
        "booking_id": "BKG-0012",
    }


def test_public_ids_reject_wrong_prefix():
    try:
        parse_public_id("BKG-0007", "FLT")
    except ValueError as exc:
        assert "FLT-0001" in str(exc)
    else:
        raise AssertionError("wrong entity prefix must be rejected")


def test_openapi_describes_public_flight_id_as_prefixed_string():
    schema = flight_app.openapi()["paths"]["/api/v1/flights/{flightId}"]["get"]
    flight_id = next(item for item in schema["parameters"] if item["name"] == "flightId")

    assert flight_id["schema"]["type"] == "string"
    assert flight_id["schema"]["pattern"] == r"^FLT-\d{4,}$"


def test_flight_route_rejects_booking_id_prefix_before_service_call():
    response = TestClient(flight_app).get("/api/v1/flights/BKG-0001")

    assert response.status_code == 422


@pytest.mark.parametrize(
    ("type_cls", "prefix"),
    [
        (UserId, "USR"),
        (AirportId, "APT"),
        (AirlineId, "AIR"),
        (PlaneId, "PLN"),
        (FlightId, "FLT"),
        (SeatId, "SEA"),
        (BookingId, "BKG"),
        (TicketId, "TKT"),
        (PaymentId, "PAY"),
        (VoucherId, "VCH"),
        (TierRuleId, "TIR"),
    ],
)
def test_all_entity_prefixes_parse_and_serialize(type_cls, prefix):
    val = parse_public_id(f"{prefix}-0042", prefix)
    assert val == 42

    class Item(BaseModel):
        id: type_cls

    item = Item(id=f"{prefix}-0042")
    assert item.id == 42
    assert item.model_dump(mode="json")["id"] == f"{prefix}-0042"

    with pytest.raises(ValueError):
        parse_public_id(f"BAD-{prefix}-0042", prefix)
