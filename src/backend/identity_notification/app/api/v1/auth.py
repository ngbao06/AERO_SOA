from typing import Optional

from fastapi import APIRouter, Header, status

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
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import NotImplementedException

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[RegisterResponseData],
    operation_id="registerUser",
)
async def register(req: RegisterRequest):
    raise NotImplementedException("User registration persistence and verification email are not implemented yet in Sprint 2.")


@router.post(
    "/verify-email",
    response_model=ResponseEnvelope[VerifyEmailResponseData],
    operation_id="verifyEmail",
)
async def verify_email(req: VerifyEmailRequest):
    raise NotImplementedException("Email verification persistence is not implemented yet in Sprint 2.")


@router.post(
    "/login",
    response_model=ResponseEnvelope[LoginResponseData],
    operation_id="loginUser",
)
async def login(req: LoginRequest):
    raise NotImplementedException("Real user authentication is not implemented yet in Sprint 2.")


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
async def refresh_token_legacy(req: Optional[RefreshTokenRequest] = None):
    raise NotImplementedException("Token refresh not implemented yet in Sprint 2.")


@router.post(
    "/refresh-token",
    response_model=ResponseEnvelope[RefreshTokenData],
    operation_id="refreshToken",
)
async def refresh_token(req: Optional[RefreshTokenRequest] = None):
    raise NotImplementedException("Token refresh not implemented yet in Sprint 2.")


@router.post("/logout", operation_id="logoutUser")
async def logout(req: Optional[LogoutRequest] = None):
    raise NotImplementedException("Logout session invalidation not implemented yet in Sprint 2.")


@router.get("/verify", operation_id="verifyTokenInternal")
async def verify_token_internal(authorization: Optional[str] = Header(None)):
    raise NotImplementedException("Internal token verification not implemented yet in Sprint 2.")
