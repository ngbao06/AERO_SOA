from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class UserRole(str, Enum):
    CUSTOMER = "CUSTOMER"
    ADMIN = "ADMIN"
    AIRLINE_STAFF = "AIRLINE_STAFF"


class TokenPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str = Field(..., alias="userId")
    email: str
    role: UserRole = UserRole.CUSTOMER
    roles: Optional[List[str]] = None
    exp: int
    iat: Optional[int] = None
    iss: Optional[str] = "aero-identity-service"
    aud: Optional[str] = "aero-microservices"
