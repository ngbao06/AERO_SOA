from enum import Enum
from typing import Any, Dict, List, Optional

from src.backend.shared.envelopes.response import ErrorDetail


class ErrorCode(str, Enum):
    # Common HTTP / System Errors
    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR"
    SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE"
    UPSTREAM_UNAVAILABLE = "UPSTREAM_UNAVAILABLE"
    GATEWAY_TIMEOUT = "GATEWAY_TIMEOUT"
    NOT_IMPLEMENTED = "NOT_IMPLEMENTED"

    # Identity & Auth
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    TOKEN_EXPIRED = "TOKEN_EXPIRED"
    TOKEN_REVOKED = "TOKEN_REVOKED"
    USER_NOT_FOUND = "USER_NOT_FOUND"
    EMAIL_ALREADY_EXISTS = "EMAIL_ALREADY_EXISTS"
    ACCOUNT_NOT_VERIFIED = "ACCOUNT_NOT_VERIFIED"

    # Flight Catalog
    FLIGHT_NOT_FOUND = "FLIGHT_NOT_FOUND"
    AIRPORT_NOT_FOUND = "AIRPORT_NOT_FOUND"
    AIRLINE_NOT_FOUND = "AIRLINE_NOT_FOUND"
    PLANE_NOT_FOUND = "PLANE_NOT_FOUND"
    CABIN_LAYOUT_INVALID = "CABIN_LAYOUT_INVALID"
    INVALID_STATUS_TRANSITION = "INVALID_STATUS_TRANSITION"

    # Booking & Seat
    SEAT_NOT_FOUND = "SEAT_NOT_FOUND"
    SEAT_ALREADY_LOCKED = "SEAT_ALREADY_LOCKED"
    SEAT_ALREADY_SOLD = "SEAT_ALREADY_SOLD"
    SEAT_LOCK_CONFLICT = "SEAT_LOCK_CONFLICT"
    SEAT_LOCK_EXPIRED = "SEAT_LOCK_EXPIRED"
    SEAT_LOCK_REQUIRED = "SEAT_LOCK_REQUIRED"
    SEAT_NOT_IN_LAYOUT = "SEAT_NOT_IN_LAYOUT"
    BOOKING_NOT_FOUND = "BOOKING_NOT_FOUND"
    INVALID_BOOKING_STATUS = "INVALID_BOOKING_STATUS"

    # Payment
    PAYMENT_NOT_FOUND = "PAYMENT_NOT_FOUND"
    IDEMPOTENCY_CONFLICT = "IDEMPOTENCY_CONFLICT"
    IDEMPOTENCY_KEY_REQUIRED = "IDEMPOTENCY_KEY_REQUIRED"
    PAYMENT_FAILED = "PAYMENT_FAILED"
    PAYMENT_EXPIRED = "PAYMENT_EXPIRED"
    INVALID_PAYMENT_SIGNATURE = "INVALID_PAYMENT_SIGNATURE"

    # Loyalty & Voucher
    VOUCHER_NOT_FOUND = "VOUCHER_NOT_FOUND"
    VOUCHER_EXPIRED = "VOUCHER_EXPIRED"
    VOUCHER_MAX_USAGE_REACHED = "VOUCHER_MAX_USAGE_REACHED"
    VOUCHER_MIN_SPEND_NOT_MET = "VOUCHER_MIN_SPEND_NOT_MET"
    INSUFFICIENT_POINTS = "INSUFFICIENT_POINTS"


class AppException(Exception):
    """Base application exception for all AERO_SOA microservices."""

    def __init__(
        self,
        code: ErrorCode | str,
        message: str,
        status_code: int = 400,
        details: Optional[List[ErrorDetail]] = None,
        extra: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.code = code.value if isinstance(code, ErrorCode) else code
        self.message = message
        self.status_code = status_code
        self.details = details
        self.extra = extra or {}


class NotFoundException(AppException):
    def __init__(
        self, message: str = "Resource not found", code: ErrorCode | str = ErrorCode.NOT_FOUND
    ):
        super().__init__(code=code, message=message, status_code=404)


class UnauthorizedException(AppException):
    def __init__(
        self, message: str = "Unauthorized", code: ErrorCode | str = ErrorCode.UNAUTHORIZED
    ):
        super().__init__(code=code, message=message, status_code=401)


class ForbiddenException(AppException):
    def __init__(self, message: str = "Forbidden", code: ErrorCode | str = ErrorCode.FORBIDDEN):
        super().__init__(code=code, message=message, status_code=403)


class ConflictException(AppException):
    def __init__(self, message: str = "Conflict", code: ErrorCode | str = ErrorCode.CONFLICT):
        super().__init__(code=code, message=message, status_code=409)


class ValidationException(AppException):
    def __init__(
        self,
        message: str = "Validation error",
        details: Optional[List[ErrorDetail]] = None,
    ):
        super().__init__(
            code=ErrorCode.VALIDATION_ERROR,
            message=message,
            status_code=422,
            details=details,
        )


class NotImplementedException(AppException):
    def __init__(
        self,
        message: str = "This endpoint is not implemented yet in Sprint 2",
        code: ErrorCode | str = ErrorCode.NOT_IMPLEMENTED,
    ):
        super().__init__(code=code, message=message, status_code=501)
