from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class UserDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str = Field(..., alias="userId")
    email: str
    full_name: str = Field(..., alias="fullName")
    role: str
    status: str
    phone: Optional[str] = None
    created_at: str = Field(..., alias="createdAt")
    updated_at: Optional[str] = Field(None, alias="updatedAt")


class UpdateUserStatusRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="BLOCKED")
    reason: Optional[str] = Field(None, example="Suspicious activity")
