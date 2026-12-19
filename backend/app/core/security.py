import hashlib
import re
import secrets
from datetime import datetime, timezone
from typing import Tuple
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError

from app.core.config import settings

# Initialize Argon2 PasswordHasher with standard recommended parameters
ph = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


def hash_password(password: str) -> str:
    """
    Securely hashes a plaintext password using Argon2id.
    """
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies a plaintext password against its Argon2 hash.
    Safe against timing attacks.
    """
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False
    except Exception:
        return False


def validate_password_strength(password: str) -> Tuple[bool, str]:
    """
    Enforces minimum password criteria aligned with frontend validation rules:
    - Minimum length (settings.PASSWORD_MIN_LENGTH, default 8)
    - At least one uppercase letter (A-Z)
    - At least one lowercase letter (a-z)
    - At least one digit (0-9)
    """
    min_len = settings.PASSWORD_MIN_LENGTH
    if len(password) < min_len:
        return False, f"Password must be at least {min_len} characters long."
    if not re.search(r"[A-Z]", password):
        return False, "Password must contain at least one uppercase letter (A-Z)."
    if not re.search(r"[a-z]", password):
        return False, "Password must contain at least one lowercase letter (a-z)."
    if not re.search(r"[0-9]", password):
        return False, "Password must contain at least one digit (0-9)."
    return True, ""


def generate_secure_token(nbytes: int = 32) -> str:
    """Generates a cryptographically secure URL-safe random string."""
    return secrets.token_urlsafe(nbytes)


def hash_token(raw_token: str) -> str:
    """
    Hashes a sensitive token (such as refresh tokens or email verification codes)
    using SHA-256 for secure database storage.
    """
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def ensure_utc(dt) -> datetime:
    """
    Ensures datetime is timezone-aware in UTC.
    Safely normalizes SQLite offset-naive timestamps and PostgreSQL offset-aware timestamps.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
