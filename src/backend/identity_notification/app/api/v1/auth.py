from fastapi import APIRouter, Header, status

from src.backend.identity_notification.app.schemas.auth import (
    GoogleAuthRequest,
    LoginRequest,
    LoginResponseData,
    RefreshTokenRequest,
    RegisterRequest,
    RegisterResponseData,
    TokenData,
    UserProfileData,
    VerifyEmailRequest,
    VerifyEmailResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[RegisterResponseData],
)
async def register(req: RegisterRequest):
    data = RegisterResponseData(
        userId="usr_sample_123456",
        email=req.email,
        status="PENDING_VERIFICATION",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/verify-email", response_model=ResponseEnvelope[VerifyEmailResponseData])
async def verify_email(req: VerifyEmailRequest):
    data = VerifyEmailResponseData(
        userId="usr_sample_123456",
        status="ACTIVE",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/login", response_model=ResponseEnvelope[LoginResponseData])
async def login(req: LoginRequest):
    tokens = TokenData(
        accessToken="mock_access_token_jwt",
        refreshToken="mock_refresh_token_jwt",
        tokenType="Bearer",
        expiresIn=900,
    )
    user = UserProfileData(
        userId="usr_sample_123456",
        email=req.email,
        fullName="Nguyen Van A",
        role="CUSTOMER",
        status="ACTIVE",
        createdAt="2026-09-10T08:30:00Z",
    )
    return ResponseEnvelope.ok(data=LoginResponseData(tokens=tokens, user=user))


@router.post("/google", response_model=ResponseEnvelope[LoginResponseData])
async def google_auth(req: GoogleAuthRequest):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Google OAuth requires external client ID configuration.",
        status_code=501,
    )


@router.post("/refresh-token", response_model=ResponseEnvelope[TokenData])
async def refresh_token(req: RefreshTokenRequest):
    tokens = TokenData(
        accessToken="new_mock_access_token_jwt",
        refreshToken=req.refresh_token,
        tokenType="Bearer",
        expiresIn=900,
    )
    return ResponseEnvelope.ok(data=tokens)


@router.post("/logout", response_model=ResponseEnvelope[dict])
async def logout(authorization: str = Header(None)):
    return ResponseEnvelope.ok(data={"message": "Successfully logged out"})


@router.get("/me", response_model=ResponseEnvelope[UserProfileData])
async def get_my_profile(x_user_id: str = Header("usr_sample_123456")):
    user = UserProfileData(
        userId=x_user_id,
        email="passenger@example.com",
        fullName="Nguyen Van A",
        role="CUSTOMER",
        status="ACTIVE",
        createdAt="2026-09-10T08:30:00Z",
    )
    return ResponseEnvelope.ok(data=user)
