from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class UserRole(str, Enum):
    PASSENGER = "PASSENGER"
    GATE_AGENT = "GATE_AGENT"
    ADMIN = "ADMIN"
    CUSTOMER = "CUSTOMER"
    AIRLINE_STAFF = "AIRLINE_STAFF"


class TokenPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str = Field(..., alias="userId")
    email: str
    role: str = "PASSENGER"
    roles: Optional[List[str]] = None
    exp: int
    iat: Optional[int] = None
    iss: Optional[str] = "aero-identity-service"
    aud: Optional[str] = "aero-microservices"
