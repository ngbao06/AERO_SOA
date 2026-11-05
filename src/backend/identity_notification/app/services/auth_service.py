import asyncio
import logging
import secrets
import smtplib
import string
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.identity_notification.app.core.config import settings
from src.backend.identity_notification.app.core.redis_client import (
    blacklist_token,
    get_redis_client,
    is_refresh_token_valid,
    revoke_refresh_token,
    store_refresh_token,
)
from src.backend.identity_notification.app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from src.backend.identity_notification.app.repositories.user_repository import UserRepository
from src.backend.identity_notification.app.schemas.auth import (
    LoginRequest,
    LoginResponseData,
    RefreshTokenData,
    RefreshTokenRequest,
    RegisterRequest,
    RegisterResponseData,
    TokenData,
    UserProfileData,
    VerifyEmailRequest,
    VerifyEmailResponseData,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.user_repo = UserRepository(session)

    async def register(self, req: RegisterRequest) -> RegisterResponseData:
        existing = await self.user_repo.get_by_email(req.email)
        if existing:
            raise AppException(
                code=ErrorCode.EMAIL_ALREADY_EXISTS,
                message="An account with this email address already exists.",
                status_code=409,
            )

        hashed = hash_password(req.password)
        user = await self.user_repo.create(
            email=req.email,
            password_hash=hashed,
            full_name=req.full_name,
            phone=req.phone,
            role="PASSENGER",
            status="PENDING_VERIFICATION",
        )

        # Generate cryptographically secure 6-digit OTP using secrets and store in Redis with 10min TTL
        otp_code = "".join(secrets.choice(string.digits) for _ in range(6))
        r = get_redis_client()
        await r.set(f"otp:{user.email}", otp_code, ex=600)

        # Dispatch verification email to Mailpit SMTP asynchronously (non-blocking thread)
        msg = EmailMessage()
        msg["Subject"] = "Mã xác thực tài khoản AERO_SOA"
        msg["From"] = "no-reply@aero.test"
        msg["To"] = user.email
        msg.set_content(
            f"Xin chào {user.full_name},\n\n"
            f"Mã OTP xác thực tài khoản AERO_SOA của bạn là: {otp_code}\n"
            f"Mã này có hiệu lực trong 10 phút (tối đa 5 lần thử).\n\n"
            f"Trân trọng,\nĐội ngũ AERO_SOA"
        )

        def _send_mail():
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5.0) as smtp:
                smtp.send_message(msg)

        try:
            await asyncio.to_thread(_send_mail)
        except Exception as exc:
            logging.getLogger(__name__).error(
                f"Failed to deliver verification email to {user.email}: {exc}"
            )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message="Failed to deliver verification email. Please check your email configuration and try again.",
                status_code=503,
            ) from exc

        return RegisterResponseData(
            userId=str(user.id),
            email=user.email,
            status=user.status,
        )

    async def verify_email(self, req: VerifyEmailRequest) -> VerifyEmailResponseData:
        user = await self.user_repo.get_by_email(req.email)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message="User account not found for verification.",
                status_code=404,
            )

        r = get_redis_client()
        attempts_key = f"otp:attempts:{req.email}"
        attempts = int(await r.get(attempts_key) or 0)
        if attempts >= 5:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Exceeded maximum verification attempts (5). Please request a new OTP code.",
                status_code=400,
            )

        stored_otp = await r.get(f"otp:{req.email}")
        if not stored_otp or stored_otp != req.code:
            await r.incr(attempts_key)
            await r.expire(attempts_key, 600)
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Invalid or expired OTP verification code.",
                status_code=400,
            )

        await r.delete(f"otp:{req.email}")
        await r.delete(attempts_key)

        user.status = "ACTIVE"
        user.email_verified_at = datetime.now(timezone.utc)
        await self.session.flush()

        return VerifyEmailResponseData(
            userId=str(user.id),
            status=user.status,
        )

    async def login(self, req: LoginRequest) -> LoginResponseData:
        user = await self.user_repo.get_by_email(req.email)
        if not user or not verify_password(user.password_hash or "", req.password):
            raise AppException(
                code=ErrorCode.INVALID_CREDENTIALS,
                message="Invalid email address or password.",
                status_code=401,
            )

        if user.status == "PENDING_VERIFICATION":
            raise AppException(
                code=ErrorCode.ACCOUNT_NOT_VERIFIED,
                message="Account pending verification. Please verify your email before logging in.",
                status_code=403,
            )

        if user.status in ("SUSPENDED", "INACTIVE"):
            raise AppException(
                code=ErrorCode.FORBIDDEN,
                message="Your account has been deactivated or suspended.",
                status_code=403,
            )

        access_token = create_access_token(
            user_id=str(user.id),
            email=user.email,
            role=user.role,
        )
        refresh_token = create_refresh_token(user_id=str(user.id))

        await store_refresh_token(
            str(user.id), refresh_token, ttl_days=settings.REFRESH_TOKEN_EXPIRE_DAYS
        )

        tokens = TokenData(
            accessToken=access_token,
            refreshToken=refresh_token,
            tokenType="Bearer",
            expiresIn=900,
        )
        profile = UserProfileData(
            userId=str(user.id),
            email=user.email,
            fullName=user.full_name,
            role=user.role,
            status=user.status,
            phone=user.phone,
            createdAt=user.created_at.isoformat() if user.created_at else None,
        )
        return LoginResponseData(
            accessToken=access_token,
            refreshToken=refresh_token,
            tokenType="Bearer",
            expiresIn=900,
            refreshExpiresIn=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
            user=profile,
            tokens=tokens,
        )

    async def refresh_token(self, req: Optional[RefreshTokenRequest] = None) -> RefreshTokenData:
        if not req or not req.refresh_token:
            raise AppException(
                code=ErrorCode.UNAUTHORIZED,
                message="Refresh token is required.",
                status_code=401,
            )

        try:
            payload = decode_token(req.refresh_token)
        except Exception:
            raise AppException(
                code=ErrorCode.TOKEN_EXPIRED,
                message="Refresh token is invalid or expired.",
                status_code=401,
            ) from None

        user_id = payload.get("userId") or payload.get("sub")
        valid = await is_refresh_token_valid(user_id, req.refresh_token)
        if not valid:
            raise AppException(
                code=ErrorCode.TOKEN_EXPIRED,
                message="Refresh token has been revoked or is no longer valid.",
                status_code=401,
            )

        user = await self.user_repo.get_by_id(user_id)
        if not user or user.status != "ACTIVE":
            raise AppException(
                code=ErrorCode.UNAUTHORIZED,
                message="User associated with token is not active.",
                status_code=401,
            )

        new_access = create_access_token(
            user_id=str(user.id),
            email=user.email,
            role=user.role,
        )
        return RefreshTokenData(
            accessToken=new_access,
            tokenType="Bearer",
            expiresIn=900,
        )

    async def logout(
        self,
        access_token: Optional[str] = None,
        refresh_token: Optional[str] = None,
    ) -> None:
        if access_token:
            jti = None
            ttl = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
            try:
                payload = decode_token(access_token)
                jti = payload.get("jti")
                exp = payload.get("exp")
                if exp:
                    now = int(datetime.now(timezone.utc).timestamp())
                    ttl = max(1, exp - now)
            except Exception:
                pass
            await blacklist_token(access_token, ttl_seconds=ttl, jti=jti)
        if refresh_token:
            try:
                payload = decode_token(refresh_token)
                uid = payload.get("userId") or payload.get("sub")
                if uid:
                    await revoke_refresh_token(uid)
            except Exception:
                pass
