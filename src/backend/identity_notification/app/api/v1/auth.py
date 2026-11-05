import uuid
from typing import Optional

import jwt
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
from src.backend.shared.exceptions.base import AppException, ErrorCode, NotImplementedException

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
async def verify_token_internal(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db_session),
):
    if not authorization or not authorization.startswith("Bearer "):
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Missing or malformed Authorization Bearer header.",
            status_code=401,
        )
    token = authorization[7:].strip()
    if not token or token in ("undefined", "null"):
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Invalid authentication token provided.",
            status_code=401,
        )

    # 1. Check RS256 signature and expiry
    try:
        claims = decode_token(token)
    except jwt.ExpiredSignatureError:
        raise AppException(
            code=ErrorCode.TOKEN_EXPIRED,
            message="Authentication token has expired.",
            status_code=401,
        )
    except jwt.InvalidAlgorithmError:
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Invalid token algorithm. Only RS256 tokens are accepted.",
            status_code=401,
        )
    except jwt.PyJWTError as e:
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message=f"Invalid authentication token: {str(e)}",
            status_code=401,
        )
    except Exception as e:
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message=f"Authentication token verification failed: {str(e)}",
            status_code=401,
        )

    # 2. Check blacklist in Redis (Fail-closed on Redis failure)
    jti = claims.get("jti")
    try:
        if await is_token_blacklisted(token, jti):
            raise AppException(
                code=ErrorCode.TOKEN_REVOKED,
                message="Authentication token has been revoked. Please log in again.",
                status_code=401,
            )
    except AppException:
        raise
    except Exception as exc:
        raise AppException(
            code=ErrorCode.UPSTREAM_UNAVAILABLE,
            message=f"Unable to verify token revocation status: {str(exc)}",
            status_code=503,
        )

    # 3. Check standardized RBAC role
    role = claims.get("role")
    valid_roles = {"PASSENGER", "GATE_AGENT", "ADMIN"}
    if role not in valid_roles:
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message=f"Invalid role '{role}'. Valid roles are: {', '.join(sorted(valid_roles))}",
            status_code=403,
        )

    # 4. Check user status in database
    user_id_str = claims.get("userId") or claims.get("sub")
    if user_id_str:
        try:
            u_id = uuid.UUID(str(user_id_str))
            service = AuthService(db)
            user = await service.user_repo.get_by_id(u_id)
            if not user:
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="User associated with token does not exist.",
                    status_code=401,
                )
            if user.status != "ACTIVE":
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message=f"User account status is '{user.status}'. Access denied.",
                    status_code=401,
                )
            claims["role"] = user.role
            claims["email"] = user.email
            claims["userId"] = str(user.id)
            claims["sub"] = str(user.id)
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.UPSTREAM_UNAVAILABLE,
                message=f"Database user status check unavailable: {str(exc)}",
                status_code=503,
            )

    return ResponseEnvelope.ok(data=claims)
