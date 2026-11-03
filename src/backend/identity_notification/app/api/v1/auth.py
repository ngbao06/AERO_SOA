from typing import Optional

from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.identity_notification.app.core.database import get_db_session
from src.backend.identity_notification.app.core.redis_client import is_token_blacklisted
from src.backend.identity_notification.app.core.security import decode_token
from src.backend.identity_notification.app.schemas.auth import (
    GoogleCallbackRequest,
    GoogleLoginRequest,
    LoginRequest,
    LoginResponseData,
    LogoutRequest,
    RefreshTokenData,
    RefreshTokenRequest,
    RegisterRequest,
    RegisterResponseData,
    VerifyEmailRequest,
    VerifyEmailResponseData,
)
from src.backend.identity_notification.app.services.auth_service import AuthService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import NotImplementedException

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[RegisterResponseData],
    operation_id="registerUser",
)
async def register(
    req: RegisterRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    data = await service.register(req)
    return ResponseEnvelope.ok(data=data)


@router.post(
    "/verify-email",
    response_model=ResponseEnvelope[VerifyEmailResponseData],
    operation_id="verifyEmail",
)
async def verify_email(
    req: VerifyEmailRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    data = await service.verify_email(req)
    return ResponseEnvelope.ok(data=data)


@router.post(
    "/login",
    response_model=ResponseEnvelope[LoginResponseData],
    operation_id="loginUser",
)
async def login(
    req: LoginRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    data = await service.login(req)
    return ResponseEnvelope.ok(data=data)


@router.get("/google", operation_id="googleLoginRedirect")
async def google_login():
    raise NotImplementedException("Google OAuth redirection not implemented yet in Sprint 2.")


@router.post("/google", operation_id="googleLoginAuth")
async def google_auth(req: GoogleLoginRequest):
    raise NotImplementedException("Google OAuth token exchange not implemented yet in Sprint 2.")


@router.get("/google/callback", operation_id="googleLoginCallbackGet")
async def google_callback_get(state: str, code: Optional[str] = None, error: Optional[str] = None):
    raise NotImplementedException("Google OAuth callback not implemented yet in Sprint 2.")


@router.post("/google/callback", operation_id="googleLoginCallbackPost")
async def google_callback_post(req: GoogleCallbackRequest):
    raise NotImplementedException("Google OAuth callback not implemented yet in Sprint 2.")


@router.post(
    "/refresh",
    response_model=ResponseEnvelope[RefreshTokenData],
    operation_id="refreshTokenLegacy",
)
async def refresh_token_legacy(
    req: Optional[RefreshTokenRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    data = await service.refresh_token(req)
    return ResponseEnvelope.ok(data=data)


@router.post(
    "/refresh-token",
    response_model=ResponseEnvelope[RefreshTokenData],
    operation_id="refreshToken",
)
async def refresh_token(
    req: Optional[RefreshTokenRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    data = await service.refresh_token(req)
    return ResponseEnvelope.ok(data=data)


@router.post("/logout", operation_id="logoutUser")
async def logout(
    req: Optional[LogoutRequest] = None,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db_session),
):
    service = AuthService(db)
    access_token = None
    if authorization and authorization.startswith("Bearer "):
        access_token = authorization[7:].strip()
    refresh_token_val = req.refresh_token if req and hasattr(req, "refresh_token") else None
    await service.logout(access_token=access_token, refresh_token=refresh_token_val)
    return ResponseEnvelope.ok(data={"message": "Logged out successfully"})


@router.get("/verify", operation_id="verifyTokenInternal")
async def verify_token_internal(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        return ResponseEnvelope.fail(code="UNAUTHORIZED", message="Missing authorization header")
    token = authorization[7:].strip()
    try:
        if await is_token_blacklisted(token):
            return ResponseEnvelope.fail(code="TOKEN_REVOKED", message="Token has been revoked")
        claims = decode_token(token)
        return ResponseEnvelope.ok(data=claims)
    except Exception as e:
        return ResponseEnvelope.fail(code="UNAUTHORIZED", message=str(e))
