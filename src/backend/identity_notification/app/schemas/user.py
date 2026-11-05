from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from src.backend.shared.public_id import UserId


class UpdateProfileRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    full_name: Optional[str] = Field(None, alias="fullName", min_length=2, max_length=255)
    phone: Optional[str] = Field(None)
    date_of_birth: Optional[str] = Field(None, alias="dateOfBirth")
    identity_document: Optional[str] = Field(None, alias="identityDocument")


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    current_password: str = Field(..., alias="currentPassword")
    new_password: str = Field(..., alias="newPassword", min_length=8)


class ChangeEmailRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    new_email: EmailStr = Field(..., alias="newEmail")
    current_password: str = Field(..., alias="currentPassword")


class ChangeEmailData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    message: str = Field("Verification code sent to new email")
    pending_email: str = Field(..., alias="pendingEmail")


class VerifyEmailChangeRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    otp: str = Field(..., min_length=4, max_length=10)


class VerifyEmailChangeData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str
    status: str = Field("ACTIVE")


class AdminUpdateRoleRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    role: str = Field(..., example="GATE_AGENT")
    reason: Optional[str] = Field(None)


class AdminUpdateRoleData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    role: str


class AdminUpdateStatusRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="SUSPENDED")
    reason: Optional[str] = Field(None)


class AdminUpdateStatusData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    status: str


class UserProfile(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[UserId] = None
    user_id: UserId = Field(..., alias="userId")
    email: str
    full_name: str = Field(..., alias="fullName")
    role: str
    status: str
    phone: Optional[str] = None
    date_of_birth: Optional[str] = Field(None, alias="dateOfBirth")
    identity_document: Optional[str] = Field(None, alias="identityDocument")
    created_at: Optional[str] = Field(None, alias="createdAt")
