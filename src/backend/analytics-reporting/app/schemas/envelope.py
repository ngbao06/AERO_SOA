from typing import Generic, TypeVar, Optional, Any
from pydantic import BaseModel, Field
import datetime
import uuid

T = TypeVar("T")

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
