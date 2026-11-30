from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
from typing import Generic, TypeVar, Optional, Any, List, Literal
from datetime import datetime, timezone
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
            if type(value.get("eventVersion")) is not int:
                raise ValueError("eventVersion must be an integer")
            if not isinstance(value.get("occurredAt"), str):
                raise ValueError("occurredAt must be an ISO-8601 string")
        return value


class DomainEventEnvelope(BaseModel):
    """Non-Saga domain event envelope (e.g. UserRegistered v1 where sagaId is absent)."""

    eventId: uuid.UUID
    eventType: str = Field(min_length=1)
    eventVersion: Literal[1]
    occurredAt: AwareDatetime
    producer: str = Field(min_length=1)
    sagaId: Optional[uuid.UUID] = None
    correlationId: uuid.UUID
    causationId: Optional[uuid.UUID] = None
    payload: dict[str, Any]

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def validate_identity(cls, value):
        if isinstance(value, dict):
            if "causationId" in value and value["causationId"] is None:
                raise ValueError("causationId must be a UUID when supplied")
            if type(value.get("eventVersion")) is not int:
                raise ValueError("eventVersion must be an integer")
            if not isinstance(value.get("occurredAt"), str):
                raise ValueError("occurredAt must be an ISO-8601 string")
        return value


class APIErrorDetail(BaseModel):
    field: Optional[str] = None
    message: str

class APIError(BaseModel):
    code: str
    details: List[Any] = Field(default_factory=list)

class PaginatedData(BaseModel, Generic[T]):
    items: List[T]
    page: int
    pageSize: int
    totalItems: int
    totalPages: int

class APIResponse(BaseModel, Generic[T]):
    success: bool
    message: str
    data: Optional[T] = None
    error: Optional[APIError] = None
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    requestId: str = Field(default_factory=lambda: str(uuid.uuid4()))

    @classmethod
    def ok(cls, data: T, message: str = "Success", request_id: Optional[str] = None):
        return cls(
            success=True,
            message=message,
            data=data,
            error=None,
            requestId=request_id or str(uuid.uuid4())
        )

    @classmethod
    def fail(cls, code: str, message: str, details: Optional[List[Any]] = None, request_id: Optional[str] = None):
        return cls(
            success=False,
            message=message,
            data=None,
            error=APIError(code=code, details=details or []),
            requestId=request_id or str(uuid.uuid4())
        )
