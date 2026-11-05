import re

from fastapi import Path, Query
from pydantic_core import core_schema


def parse_public_id(value: object, prefix: str) -> int:
    if isinstance(value, bool):
        raise ValueError("ID must be a positive integer")
    if isinstance(value, int):
        entity_id = value
    else:
        raw = str(value).strip().upper()
        if raw.isdigit():
            entity_id = int(raw)
        else:
            match = re.fullmatch(rf"{re.escape(prefix)}-(\d+)", raw)
            if not match:
                raise ValueError(f"ID must use format {prefix}-0001")
            entity_id = int(match.group(1))
    if entity_id <= 0:
        raise ValueError("ID must be greater than zero")
    return entity_id


def format_public_id(value: int, prefix: str) -> str:
    return f"{prefix}-{value:04d}"


def public_id_path(prefix: str, alias: str):
    return Path(
        ...,
        alias=alias,
        json_schema_extra={
            "type": "string",
            "pattern": rf"^{prefix}-\d{{4,}}$",
            "example": f"{prefix}-0001",
        },
    )


def public_id_query(prefix: str, alias: str):
    return Query(
        None,
        alias=alias,
        json_schema_extra={
            "type": "string",
            "pattern": rf"^{prefix}-\d{{4,}}$",
            "example": f"{prefix}-0001",
        },
    )


class BasePublicId(int):
    _prefix: str = ""

    @classmethod
    def __get_pydantic_core_schema__(cls, _source_type, _handler):
        prefix = cls._prefix
        return core_schema.no_info_before_validator_function(
            lambda value: parse_public_id(value, prefix),
            core_schema.int_schema(gt=0),
            serialization=core_schema.plain_serializer_function_ser_schema(
                lambda value: format_public_id(value, prefix),
                return_schema=core_schema.str_schema(),
            ),
        )

    @classmethod
    def __get_pydantic_json_schema__(cls, _core_schema, _handler):
        prefix = cls._prefix
        return {
            "type": "string",
            "pattern": rf"^{prefix}-\d{{4,}}$",
            "examples": [f"{prefix}-0001"],
        }


class UserId(BasePublicId):
    _prefix = "USR"


class AirportId(BasePublicId):
    _prefix = "APT"


class AirlineId(BasePublicId):
    _prefix = "AIR"


class PlaneId(BasePublicId):
    _prefix = "PLN"


class FlightId(BasePublicId):
    _prefix = "FLT"


class SeatId(BasePublicId):
    _prefix = "SEA"


class BookingId(BasePublicId):
    _prefix = "BKG"


class TicketId(BasePublicId):
    _prefix = "TKT"


class PaymentId(BasePublicId):
    _prefix = "PAY"


class VoucherId(BasePublicId):
    _prefix = "VCH"


class TierRuleId(BasePublicId):
    _prefix = "TIR"


def generate_short_id(prefix: str) -> str:
    import uuid

    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def generate_saga_id() -> str:
    return generate_short_id("SGA")


def generate_event_id() -> str:
    return generate_short_id("EVT")


def generate_lock_id() -> str:
    return generate_short_id("LCK")


def generate_message_id() -> str:
    return generate_short_id("MSG")
