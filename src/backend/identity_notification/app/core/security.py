import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from cryptography.fernet import Fernet

try:
    import bcrypt
except ImportError:
    bcrypt = None  # type: ignore

from src.backend.identity_notification.app.core.config import settings

_ph = PasswordHasher()
_PRIVATE_KEY: Optional[str] = None
_PUBLIC_KEY: Optional[str] = None


def _resolve_and_ensure_keys() -> tuple[Path, Path]:
    priv_path = Path(settings.JWT_PRIVATE_KEY_PATH)
    if not priv_path.is_absolute():
        priv_path = Path(__file__).resolve().parents[5] / settings.JWT_PRIVATE_KEY_PATH
    pub_path = Path(settings.JWT_PUBLIC_KEY_PATH)
    if not pub_path.is_absolute():
        pub_path = Path(__file__).resolve().parents[5] / settings.JWT_PUBLIC_KEY_PATH

    if not priv_path.exists() or not pub_path.exists():
        try:
            priv_path.parent.mkdir(parents=True, exist_ok=True)
            from cryptography.hazmat.primitives import serialization
            from cryptography.hazmat.primitives.asymmetric import rsa

            private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            priv_bytes = private_key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.PKCS8,
                encryption_algorithm=serialization.NoEncryption(),
            )
            pub_bytes = private_key.public_key().public_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PublicFormat.SubjectPublicKeyInfo,
            )
            priv_path.write_bytes(priv_bytes)
            pub_path.write_bytes(pub_bytes)
        except Exception as exc:
            raise RuntimeError(
                f"RS256 keypair missing and failed to auto-generate at '{priv_path}': {exc}"
            ) from exc

    return priv_path, pub_path


def get_jwt_private_key() -> str:
    global _PRIVATE_KEY
    if _PRIVATE_KEY:
        return _PRIVATE_KEY
    priv_path, _ = _resolve_and_ensure_keys()
    _PRIVATE_KEY = priv_path.read_text(encoding="utf-8")
    return _PRIVATE_KEY


def get_jwt_public_key() -> str:
    global _PUBLIC_KEY
    if _PUBLIC_KEY:
        return _PUBLIC_KEY
    _, pub_path = _resolve_and_ensure_keys()
    _PUBLIC_KEY = pub_path.read_text(encoding="utf-8")
    return _PUBLIC_KEY


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(hashed_password: str, plain_password: str) -> bool:
    if not hashed_password or not plain_password:
        return False
    if bcrypt is not None and (
        hashed_password.startswith("$2a$") or hashed_password.startswith("$2b$")
    ):
        try:
            return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
        except Exception:
            return False
    try:
        return _ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, Exception):
        return False


def create_access_token(
    user_id: str,
    email: str,
    role: str = "PASSENGER",
    expires_minutes: Optional[int] = None,
) -> str:
    expire_delta = timedelta(minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    now = datetime.now(timezone.utc)
    payload = {
        "userId": str(user_id),
        "sub": str(user_id),
        "email": email,
        "role": role,
        "iss": "aero-identity-service",
        "aud": "aero-microservices",
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
    }
    priv_key = get_jwt_private_key()
    return jwt.encode(payload, priv_key, algorithm="RS256")


def create_refresh_token(user_id: str, expires_days: Optional[int] = None) -> str:
    expire_delta = timedelta(days=expires_days or settings.REFRESH_TOKEN_EXPIRE_DAYS)
    now = datetime.now(timezone.utc)
    payload = {
        "userId": str(user_id),
        "sub": str(user_id),
        "type": "refresh",
        "iss": "aero-identity-service",
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
    }
    priv_key = get_jwt_private_key()
    return jwt.encode(payload, priv_key, algorithm="RS256")


def decode_token(token: str) -> dict:
    pub_key = get_jwt_public_key()
    return jwt.decode(
        token,
        pub_key,
        algorithms=["RS256"],
        options={"verify_aud": False},
    )


def encrypt_document(document: str) -> str:
    """Encrypts identity document plaintext using symmetric Fernet key."""
    if not document:
        return ""
    key = settings.IDENTITY_DOC_ENCRYPTION_KEY.encode()
    f = Fernet(key)
    return f.encrypt(document.encode("utf-8")).decode("utf-8")


def decrypt_document(encrypted_document: str) -> str:
    """Decrypts encrypted identity document to plaintext."""
    if not encrypted_document:
        return ""
    try:
        key = settings.IDENTITY_DOC_ENCRYPTION_KEY.encode()
        f = Fernet(key)
        return f.decrypt(encrypted_document.encode("utf-8")).decode("utf-8")
    except Exception:
        return encrypted_document
