from datetime import UTC, datetime, timedelta

import bcrypt
from jose import jwt

from backend.app.core.config import settings

# bcrypt only uses the first 72 bytes of a password, and bcrypt 5 raises
# ValueError for anything longer instead of silently truncating it.
BCRYPT_MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    password_bytes = plain_password.encode("utf-8")

    # No stored password can be this long, so reject it rather than let
    # bcrypt raise and turn a failed login into a 500.
    if len(password_bytes) > BCRYPT_MAX_PASSWORD_BYTES:
        return False

    return bcrypt.checkpw(password_bytes, hashed_password.encode("utf-8"))


def create_access_token(subject: str, expires_delta: timedelta) -> str:
    expire = datetime.now(UTC) + expires_delta

    payload = {
        "sub": subject,
        "exp": expire,
    }

    return jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
