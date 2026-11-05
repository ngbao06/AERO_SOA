from typing import Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from src.backend.shared.public_id import UserId


class RegisterRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str = Field(..., pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", example="passenger@example.com")
    password: str = Field(..., min_length=8, example="StrongPassword!123")
    full_name: str = Field(..., alias="fullName", min_length=2, example="Nguyen Van A")
    phone: Optional[str] = Field(None, example="+84901234567")
    date_of_birth: Optional[str] = Field(None, alias="dateOfBirth", example="2000-01-01")


class RegisterResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    email: str
    status: str = Field(..., example="PENDING_VERIFICATION")


class VerifyEmailRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    token: str = Field(
        ...,
        validation_alias=AliasChoices("token", "code"),
        serialization_alias="token",
        example="123456",
    )
    email: Optional[str] = None

    @property
    def code(self) -> str:
        return self.token


class VerifyEmailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    status: str = Field(..., example="ACTIVE")


class LoginRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str = Field(..., example="passenger@example.com")
    password: str = Field(..., example="StrongPassword!123")


class TokenData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    access_token: str = Field(..., alias="accessToken")
    refresh_token: str = Field(..., alias="refreshToken")
    token_type: str = Field(default="Bearer", alias="tokenType")
    expires_in: int = Field(default=900, alias="expiresIn")


class UserProfileData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[UserId] = None
    user_id: UserId = Field(..., alias="userId")
    email: str
    full_name: str = Field(..., alias="fullName")
    role: str
    status: str
    phone: Optional[str] = None
    created_at: Optional[str] = Field(None, alias="createdAt")

    def model_post_init(self, __context) -> None:
        if not self.id and self.user_id:
            self.id = self.user_id


class LoginResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    access_token: str = Field(..., alias="accessToken")
    refresh_token: str = Field(..., alias="refreshToken")
    token_type: str = Field(default="Bearer", alias="tokenType")
    expires_in: int = Field(default=900, alias="expiresIn")
    refresh_expires_in: int = Field(default=604800, alias="refreshExpiresIn")
    user: UserProfileData
    tokens: Optional[TokenData] = None


class GoogleLoginRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    authorization_code: Optional[str] = Field(None, alias="authorizationCode")
    id_token: Optional[str] = Field(None, alias="idToken")


class GoogleCallbackRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: Optional[str] = None
    state: str
    error: Optional[str] = None


class RefreshTokenRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    refresh_token: Optional[str] = Field(None, alias="refreshToken")


class RefreshTokenData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    access_token: str = Field(..., alias="accessToken")
    token_type: str = Field(default="Bearer", alias="tokenType")
    expires_in: int = Field(default=900, alias="expiresIn")


class LogoutRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    refresh_token: Optional[str] = Field(None, alias="refreshToken")
