from fastapi import Header, HTTPException, status, Depends
from typing import Optional, List
from uuid import UUID
import uuid

class AuthUser:
    def __init__(self, user_id: Optional[UUID], roles: List[str]):
        self.user_id = user_id
        self.roles = roles

    def is_admin(self) -> bool:
        return "ADMIN" in [r.upper() for r in self.roles]

def get_request_id(x_request_id: Optional[str] = Header(None)) -> str:
    return x_request_id or str(uuid.uuid4())

def get_current_user(
    x_user_id: Optional[str] = Header(None),
    x_user_roles: Optional[str] = Header(None),
    x_user_role: Optional[str] = Header(None),
) -> AuthUser:
    user_id = None
    if x_user_id:
        try:
            user_id = UUID(x_user_id)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid X-User-Id format. Expected UUID."
            )

    role_str = x_user_roles or x_user_role or ""
    roles = [r.strip() for r in role_str.split(",") if r.strip()]
    return AuthUser(user_id=user_id, roles=roles)

def require_auth(user: AuthUser = Depends(get_current_user)) -> AuthUser:
    if not user.user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Missing X-User-Id header."
        )
    return user

def require_admin(user: AuthUser = Depends(require_auth)) -> AuthUser:
    if not user.is_admin():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Admin permission required."
        )
    return user
