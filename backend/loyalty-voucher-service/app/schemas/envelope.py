from pydantic import BaseModel, Field
from typing import Generic, TypeVar, Optional, Any, List
from datetime import datetime
import uuid

T = TypeVar("T")

class APIErrorDetail(BaseModel):
    field: Optional[str] = None
    message: str

class APIError(BaseModel):
    code: str
    details: List[Any] = Field(default_factory=list)

class PaginationMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int

class PaginatedData(BaseModel, Generic[T]):
    items: List[T]
    pagination: PaginationMeta

class APIResponse(BaseModel, Generic[T]):
    success: bool
    message: str
    data: Optional[T] = None
    error: Optional[APIError] = None
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")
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
