from datetime import datetime, timedelta, timezone
from typing import Dict, Any, Optional, Tuple
import jwt
from jwt.exceptions import PyJWTError, ExpiredSignatureError, InvalidTokenError

from app.core.config import settings
from app.core.security import generate_secure_token, hash_token


class TokenError(Exception):
    """Base exception for JWT processing failures."""
    pass


class TokenExpiredError(TokenError):
    """Exception raised when JWT expiration timestamp has passed."""
    pass


class TokenInvalidError(TokenError):
    """Exception raised when JWT signature or claims are invalid."""
    pass


def create_access_token(
    subject: str,
    expires_delta: Optional[timedelta] = None,
    additional_claims: Optional[Dict[str, Any]] = None,
) -> str:
    """
    Creates a signed JWT access token.
    Claims contain:
    - sub: subject (Faculty UUID as string)
    - type: "access"
    - iat: issued-at timestamp (UTC)
    - exp: expiration timestamp (UTC)
    """
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    payload: Dict[str, Any] = {
        "sub": str(subject),
        "type": "access",
        "jti": generate_secure_token(16),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }

    if additional_claims:
        # Prevent collision with standard registered claims
        for k, v in additional_claims.items():
            if k not in ["sub", "type", "iat", "exp", "password", "password_hash"]:
                payload[k] = v

    return jwt.encode(
        payload,
        settings.effective_jwt_secret,
        algorithm=settings.JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> Dict[str, Any]:
    """
    Decodes and validates a JWT access token.
    Raises TokenExpiredError or TokenInvalidError on failure.
    """
    try:
        payload = jwt.decode(
            token,
            settings.effective_jwt_secret,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "exp", "type"]},
        )
        if payload.get("type") != "access":
            raise TokenInvalidError("Invalid token type: expected access token.")
        return payload
    except ExpiredSignatureError as e:
        raise TokenExpiredError("Access token has expired.") from e
    except (PyJWTError, InvalidTokenError) as e:
        raise TokenInvalidError("Could not validate credentials.") from e


def create_refresh_token_pair(
    subject: str,
    expires_delta: Optional[timedelta] = None,
) -> Tuple[str, str, datetime]:
    """
    Generates a secure refresh token and returns:
    (raw_token, token_hash, expires_at_datetime)
    Raw token is delivered to the client; token_hash is stored in the database.
    """
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

    # We encode a JWT structure into the refresh token to include subject and expiry securely
    payload: Dict[str, Any] = {
        "sub": str(subject),
        "type": "refresh",
        "jti": generate_secure_token(16),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }

    raw_token = jwt.encode(
        payload,
        settings.effective_jwt_secret,
        algorithm=settings.JWT_ALGORITHM,
    )
    token_hash = hash_token(raw_token)
    return raw_token, token_hash, expire


def decode_refresh_token(token: str) -> Dict[str, Any]:
    """
    Decodes and validates a refresh token's JWT structure.
    Raises TokenExpiredError or TokenInvalidError on failure.
    """
    try:
        payload = jwt.decode(
            token,
            settings.effective_jwt_secret,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "exp", "type"]},
        )
        if payload.get("type") != "refresh":
            raise TokenInvalidError("Invalid token type: expected refresh token.")
        return payload
    except ExpiredSignatureError as e:
        raise TokenExpiredError("Refresh token has expired.") from e
    except (PyJWTError, InvalidTokenError) as e:
        raise TokenInvalidError("Invalid refresh token.") from e
