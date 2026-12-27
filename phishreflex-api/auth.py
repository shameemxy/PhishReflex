"""Password hashing, JWT creation and the shared access-control dependencies."""
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash
from pydantic import BaseModel

ALGORITHM = "HS256"
USER_TOKEN_MINUTES = 60
DEMO_TOKEN_MINUTES = 30


def _load_secret() -> str:
    secret = os.environ.get("JWT_SECRET", "")
    if len(secret) < 32:
        raise RuntimeError(
            "JWT_SECRET is missing or shorter than 32 characters. Set it in the environment or .env. "
            'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    return secret


JWT_SECRET = _load_secret()

password_hash = PasswordHash.recommended()  # Argon2id
# Verified against when there is no usable hash, so every failed login costs the same time.
_DUMMY_HASH = password_hash.hash("dummy-password-for-timing")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


class CurrentUser(BaseModel):
    username: str
    role: str
    demo: bool = False


def verify_password(password: str, stored: str | None) -> bool:
    """Only Argon2 hashes are accepted. A plaintext or missing value always fails."""
    usable = bool(stored) and stored.startswith("$argon2")
    try:
        matches = password_hash.verify(password, stored if usable else _DUMMY_HASH)
    except Exception:  # malformed hash
        return False
    return usable and matches


def create_token(username: str, role: str, demo: bool = False) -> str:
    minutes = DEMO_TOKEN_MINUTES if demo else USER_TOKEN_MINUTES
    claims = {
        "sub": username,
        "role": role,
        "demo": demo,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=minutes),
    }
    return jwt.encode(claims, JWT_SECRET, algorithm=ALGORITHM)


def unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(status_code=401, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def get_current_user(token: str = Depends(oauth2_scheme)) -> CurrentUser:
    try:
        claims = jwt.decode(
            token, JWT_SECRET, algorithms=[ALGORITHM], options={"require": ["exp", "sub", "role"]}
        )
        return CurrentUser(username=claims["sub"], role=claims["role"], demo=claims.get("demo", False))
    except (jwt.InvalidTokenError, ValueError):
        raise unauthorized("Invalid or expired token")


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.demo or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def require_self_or_admin(username: str, user: CurrentUser) -> str:
    """Return the normalised username if this user may read that user's data."""
    username = username.lower()
    is_admin = user.role == "admin" and not user.demo
    if username != user.username.lower() and not is_admin:
        raise HTTPException(status_code=403, detail="Not allowed")
    return username
