import logging
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, update
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.security import (
    hash_password,
    verify_password,
    validate_password_strength,
    hash_token,
    ensure_utc,
)
from app.core.jwt import (
    create_access_token,
    create_refresh_token_pair,
    decode_refresh_token,
    TokenExpiredError,
    TokenInvalidError,
)
from app.models.faculty import Faculty
from app.models.refresh_token import RefreshToken
from app.schemas.auth import FacultyRegisterRequest, FacultyResponse
from app.services.institution_service import institution_service
from app.services.email_verification_service import email_verification_service

logger = logging.getLogger("edugen.auth")


class AuthService:
    """
    Core authentication and session lifecycle service for EduGen Faculty.
    """

    def register_faculty(self, db: Session, payload: FacultyRegisterRequest) -> Faculty:
        """
        Registers a new faculty member with Argon2 password hashing and initial verification state.
        """
        email = payload.institutional_email.strip().lower()

        # Check existing account
        existing = db.execute(
            select(Faculty).where(Faculty.institutional_email == email)
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this institutional email already exists. Please log in or reset your password.",
            )

        # Validate password strength
        is_strong, msg = validate_password_strength(payload.password)
        if not is_strong:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=msg,
            )

        # Check password confirmation if provided
        if payload.confirm_password and payload.password != payload.confirm_password:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Passwords do not match.",
            )

        # Institutional accreditation check
        accreditation = institution_service.check_institutional_email(email)
        institution_name = payload.institution_name or accreditation.get("institution_name") or "Demo Institute of Technology"
        institution_id = payload.institution_id or accreditation.get("institution_id") or "inst-1"

        # Determine initial verification status
        # If registered with recognized institutional domain, mark pending or verified
        # By default start in 'pending' to require verification step unless institutional domain is accredited
        initial_status = "pending"
        verified_at = None

        # Securely hash password
        pwd_hash = hash_password(payload.password)

        new_faculty = Faculty(
            full_name=payload.full_name.strip(),
            institutional_email=email,
            contact_email=payload.contact_email.strip() if payload.contact_email else None,
            institution_id=institution_id,
            institution_name=institution_name,
            department=payload.department.strip() if payload.department else "Computer Science & Engineering",
            designation=payload.designation.strip() if payload.designation else "Assistant Professor",
            faculty_id=payload.faculty_id.strip() if payload.faculty_id else "FAC-001",
            phone=payload.phone.strip() if payload.phone else None,
            password_hash=pwd_hash,
            verification_status=initial_status,
            verified_at=verified_at,
            is_active=True,
        )

        db.add(new_faculty)
        db.commit()
        db.refresh(new_faculty)

        # Create verification token record
        email_verification_service.create_verification_token(
            db, new_faculty.id, token_type="email"
        )

        logger.info("Faculty registered successfully: %s (%s)", new_faculty.id, email)
        return new_faculty

    def authenticate_faculty(self, db: Session, email: str, password: str) -> Faculty:
        """
        Authenticates a faculty member using institutional email and password.
        Uses constant-time password verification to prevent timing attacks.
        """
        normalized_email = email.strip().lower()
        faculty = db.execute(
            select(Faculty).where(Faculty.institutional_email == normalized_email)
        ).scalar_one_or_none()

        # Always run password verification even if user does not exist to prevent enumeration timing attacks
        dummy_hash = "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$5b8z7K4g5k4p/t9lJ9Z6G8b2c4r/A1x3v5b7n9m0k2g"
        target_hash = faculty.password_hash if faculty else dummy_hash
        valid_password = verify_password(password, target_hash)

        if not faculty or not valid_password:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid institutional email or password.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not faculty.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Faculty account is deactivated. Please contact your academic administrator.",
            )

        return faculty

    def create_session(self, db: Session, faculty: Faculty) -> Dict[str, Any]:
        """
        Issues an access token and a refresh token pair for the authenticated faculty member.
        Persists SHA-256 hash of refresh token.
        """
        access_token = create_access_token(subject=str(faculty.id))
        raw_refresh, token_hash, expires_at = create_refresh_token_pair(subject=str(faculty.id))

        refresh_record = RefreshToken(
            faculty_id=faculty.id,
            token_hash=token_hash,
            expires_at=expires_at,
            is_revoked=False,
        )
        db.add(refresh_record)
        db.commit()

        return {
            "access_token": access_token,
            "refresh_token": raw_refresh,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "user": FacultyResponse.from_orm_faculty(faculty),
        }

    def refresh_session(self, db: Session, raw_refresh_token: str) -> Dict[str, Any]:
        """
        Validates refresh token, checks revocation/expiration, and issues a rotated token pair.
        """
        try:
            payload = decode_refresh_token(raw_refresh_token)
        except TokenExpiredError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has expired. Please log in again.",
            ) from e
        except TokenInvalidError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token.",
            ) from e

        token_hash = hash_token(raw_refresh_token)
        now = datetime.now(timezone.utc)

        # Locate token record in DB
        token_record = db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        ).scalar_one_or_none()

        if not token_record:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token not recognized or already revoked.",
            )

        if token_record.is_revoked:
            logger.warning("Attempted reuse of revoked refresh token for faculty %s", token_record.faculty_id)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has been revoked.",
            )

        if ensure_utc(token_record.expires_at) <= now:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has expired.",
            )

        # Locate faculty
        faculty = db.get(Faculty, token_record.faculty_id)
        if not faculty or not faculty.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Faculty account inactive or not found.",
            )

        # Revoke used refresh token (Token rotation)
        token_record.is_revoked = True
        token_record.revoked_at = now

        # Generate new pair
        new_access_token = create_access_token(subject=str(faculty.id))
        new_raw_refresh, new_token_hash, new_expires_at = create_refresh_token_pair(subject=str(faculty.id))

        new_refresh_record = RefreshToken(
            faculty_id=faculty.id,
            token_hash=new_token_hash,
            expires_at=new_expires_at,
            is_revoked=False,
        )
        db.add(new_refresh_record)
        db.commit()

        logger.info("Rotated refresh token successfully for faculty %s", faculty.id)

        return {
            "access_token": new_access_token,
            "refresh_token": new_raw_refresh,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "user": FacultyResponse.from_orm_faculty(faculty),
        }

    def logout(self, db: Session, faculty_id: uuid.UUID, raw_refresh_token: Optional[str] = None):
        """
        Revokes the specified refresh token or all active refresh tokens for the faculty.
        """
        now = datetime.now(timezone.utc)
        if raw_refresh_token:
            token_hash = hash_token(raw_refresh_token)
            db.execute(
                update(RefreshToken)
                .where(RefreshToken.token_hash == token_hash, RefreshToken.faculty_id == faculty_id)
                .values(is_revoked=True, revoked_at=now)
            )
        else:
            # Revoke all active sessions for this faculty
            db.execute(
                update(RefreshToken)
                .where(RefreshToken.faculty_id == faculty_id, RefreshToken.is_revoked == False)  # noqa: E712
                .values(is_revoked=True, revoked_at=now)
            )
        db.commit()
        logger.info("Revoked refresh sessions for faculty %s", faculty_id)


auth_service = AuthService()
