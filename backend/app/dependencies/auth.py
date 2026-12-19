import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.jwt import decode_access_token, TokenExpiredError, TokenInvalidError
from app.dependencies.database import get_db
from app.models.faculty import Faculty

# OAuth2 scheme configured for OpenAPI Swagger UI authorization
oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/login",
    description="Enter JWT Bearer token: Bearer <token>",
    auto_error=True,
)

oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/login",
    description="Enter JWT Bearer token: Bearer <token>",
    auto_error=False,
)


def get_current_faculty(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Faculty:
    """
    Validates the JWT access token and retrieves the current authenticated Faculty record.
    Used to protect sensitive academic endpoints.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = decode_access_token(token)
        subject: Optional[str] = payload.get("sub")
        if not subject:
            raise credentials_exception
        faculty_id = uuid.UUID(subject)
    except TokenExpiredError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from e
    except (TokenInvalidError, ValueError) as e:
        raise credentials_exception from e

    faculty = db.get(Faculty, faculty_id)
    if not faculty:
        raise credentials_exception

    return faculty


def get_current_active_faculty(
    current_faculty: Faculty = Depends(get_current_faculty),
) -> Faculty:
    """
    Ensures the authenticated faculty member's account is currently active.
    """
    if not current_faculty.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty account is deactivated.",
        )
    return current_faculty


def get_current_verified_faculty(
    current_faculty: Faculty = Depends(get_current_active_faculty),
) -> Faculty:
    """
    Ensures the authenticated faculty member has completed institutional accreditation verification.
    """
    if not current_faculty.is_verified():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty institutional verification required. Please verify your institution.",
        )
    return current_faculty
