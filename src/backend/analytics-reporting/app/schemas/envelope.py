from typing import Generic, TypeVar, Optional, Any, Literal
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
import datetime
import uuid

T = TypeVar("T")

class EventEnvelope(BaseModel):
    """Version 1 envelope from shared/contracts/events/envelope.json."""

    eventId: Optional[uuid.UUID] = None
    commandId: Optional[uuid.UUID] = None
    eventType: str = Field(min_length=1)
    eventVersion: Literal[1]
    occurredAt: AwareDatetime
    producer: str = Field(min_length=1)
    sagaId: uuid.UUID
    correlationId: uuid.UUID
    causationId: Optional[uuid.UUID] = None
    payload: dict[str, Any]

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def validate_identity(cls, value):
        if isinstance(value, dict):
            if not value.get("eventId") and not value.get("commandId"):
                raise ValueError("eventId or commandId is required")
            for name in ("eventId", "commandId", "causationId"):
                if name in value and value[name] is None:
                    raise ValueError(f"{name} must be a UUID when supplied")
            if type(value.get("eventVersion")) is not int:  # noqa: E721 - bool must be rejected too.
                raise ValueError("eventVersion must be an integer")
            if not isinstance(value.get("occurredAt"), str):
                raise ValueError("occurredAt must be an ISO-8601 string")
        return value


class ErrorDetail(BaseModel):
    field: Optional[str] = None
    message: str

class APIError(BaseModel):
    code: str
    details: list[ErrorDetail]

class PaginationMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int

class PaginatedData(BaseModel, Generic[T]):
    items: list[T]
    pagination: PaginationMeta

class APIResponse(BaseModel, Generic[T]):
    success: bool
    message: str
    data: Optional[T] = None
    error: Optional[APIError] = None
    timestamp: datetime.datetime = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc))
    requestId: str = Field(default_factory=lambda: str(uuid.uuid4()))

def success_response(data: Any = None, message: str = "Success", request_id: str = None) -> APIResponse:
    resp = APIResponse(
        success=True,
        message=message,
        data=data
    )
    if request_id:
        resp.requestId = request_id
    return resp

def error_response(code: str, message: str, details: list[ErrorDetail] = None, request_id: str = None) -> APIResponse:
    resp = APIResponse(
        success=False,
        message=message,
        error=APIError(code=code, details=details or [])
    )
    if request_id:
        resp.requestId = request_id
    return resp
