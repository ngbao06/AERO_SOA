from typing import List

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.backend.shared.envelopes.response import ErrorDetail, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.utils.request_id import get_request_id


def register_exception_handlers(app: FastAPI) -> None:
    """Register uniform exception handlers returning ResponseEnvelope across all services."""

    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
        req_id = get_request_id()
        envelope = ResponseEnvelope.fail(
            code=exc.code,
            message=exc.message,
            details=exc.details,
            request_id=req_id,
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=envelope.model_dump(by_alias=True),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        req_id = get_request_id()
        details: List[ErrorDetail] = []
        for error in exc.errors():
            loc = ".".join(str(x) for x in error.get("loc", []) if x != "body")
            details.append(
                ErrorDetail(
                    field=loc or None,
                    message=error.get("msg", "Invalid value"),
                )
            )
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.VALIDATION_ERROR.value,
            message="Dữ liệu yêu cầu không hợp lệ (Validation Error)",
            details=details,
            request_id=req_id,
        )
        return JSONResponse(
            status_code=422,
            content=envelope.model_dump(by_alias=True),
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        req_id = get_request_id()
        code = ErrorCode.INTERNAL_SERVER_ERROR.value
        if exc.status_code == 404:
            code = ErrorCode.NOT_FOUND.value
        elif exc.status_code == 401:
            code = ErrorCode.UNAUTHORIZED.value
        elif exc.status_code == 403:
            code = ErrorCode.FORBIDDEN.value
        elif exc.status_code == 409:
            code = ErrorCode.CONFLICT.value

        envelope = ResponseEnvelope.fail(
            code=code,
            message=str(exc.detail),
            request_id=req_id,
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=envelope.model_dump(by_alias=True),
        )

    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        import logging

        logging.getLogger("uvicorn.error").exception(
            f"Unhandled exception on {request.method} {request.url.path}: {exc}"
        )
        req_id = get_request_id()
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.INTERNAL_SERVER_ERROR.value,
            message="Lỗi hệ thống nội bộ (Internal Server Error)",
            request_id=req_id,
        )
        return JSONResponse(
            status_code=500,
            content=envelope.model_dump(by_alias=True),
        )
