from datetime import datetime, timezone
from typing import Any, Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class PaginationMeta(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    page: int = Field(default=1, ge=1, description="Current page number")
    limit: int = Field(default=20, ge=1, alias="pageSize", description="Items per page")
    total: int = Field(default=0, ge=0, alias="totalItems", description="Total items count")
    total_pages: Optional[int] = Field(default=None, ge=0, alias="totalPages", description="Total pages")

    def model_post_init(self, __context: Any) -> None:
        if self.total_pages is None:
            eff_limit = self.limit if self.limit > 0 else 20
            self.total_pages = max(1, (self.total + eff_limit - 1) // eff_limit)


class ResponseMeta(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="ISO 8601 UTC timestamp",
    )
    request_id: Optional[str] = Field(None, alias="requestId", description="Trace request ID")
    pagination: Optional[PaginationMeta] = Field(None, description="Pagination metadata")


class ErrorDetail(BaseModel):
    field: Optional[str] = Field(None, description="Invalid field name")
    message: str = Field(..., description="Field specific error message")


class ErrorPayload(BaseModel):
    code: str = Field(..., description="Standardized error code enum")
    message: str = Field(..., description="Human-readable error description")
    details: Optional[List[ErrorDetail]] = Field(None, description="Detailed validation errors")


class ResponseEnvelope(BaseModel, Generic[T]):
    model_config = ConfigDict(populate_by_name=True)

    success: bool = Field(..., description="Operation success indicator")
    message: str = Field(..., description="Human-readable response message")
    data: Optional[T] = Field(..., description="Response payload")
    error: Optional[ErrorPayload] = Field(..., description="Error information")
    timestamp: str = Field(..., description="ISO 8601 UTC timestamp")
    request_id: str = Field(..., alias="requestId", description="Trace request ID")
    meta: ResponseMeta = Field(default_factory=ResponseMeta, description="Response metadata")

    @classmethod
    def ok(
        cls,
        data: Any = None,
        message: str = "Success",
        request_id: Optional[str] = None,
        pagination: Optional[PaginationMeta] = None,
    ) -> "ResponseEnvelope":
        from src.backend.shared.utils.request_id import get_request_id

        resolved_request_id = request_id or get_request_id()
        timestamp = datetime.now(timezone.utc).isoformat()
        meta = ResponseMeta(
            timestamp=timestamp, requestId=resolved_request_id, pagination=pagination
        )
        return cls(
            success=True,
            message=message,
            data=data,
            error=None,
            timestamp=timestamp,
            meta=meta,
            requestId=resolved_request_id,
        )

    @classmethod
    def success_response(
        cls,
        data: Any = None,
        message: str = "Success",
        request_id: Optional[str] = None,
        pagination: Optional[PaginationMeta] = None,
    ) -> "ResponseEnvelope":
        return cls.ok(data=data, message=message, request_id=request_id, pagination=pagination)

    @classmethod
    def fail(
        cls,
        code: str,
        message: str,
        details: Optional[List[ErrorDetail]] = None,
        request_id: Optional[str] = None,
    ) -> "ResponseEnvelope":
        from src.backend.shared.utils.request_id import get_request_id

        resolved_request_id = request_id or get_request_id()
        timestamp = datetime.now(timezone.utc).isoformat()
        meta = ResponseMeta(timestamp=timestamp, requestId=resolved_request_id)
        error = ErrorPayload(code=code, message=message, details=details)
        return cls(
            success=False,
            message=message,
            data=None,
            error=error,
            timestamp=timestamp,
            meta=meta,
            requestId=resolved_request_id,
        )
