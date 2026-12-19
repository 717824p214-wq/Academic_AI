import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Tuple, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.config import settings
from app.core.security import generate_secure_token, hash_token, ensure_utc
from app.models.faculty import Faculty
from app.models.verification_token import VerificationToken
from app.services.institution_service import institution_service

logger = logging.getLogger("edugen.verification")


class EmailVerificationService:
    """
    Manages faculty email verification tokens and institutional accreditation flows.
    """

    def create_verification_token(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        token_type: str = "email",
        expires_minutes: Optional[int] = None,
    ) -> Tuple[str, VerificationToken]:
        """
        Creates a new verification token for a faculty account.
        Stores SHA-256 hash in database; returns (raw_token, token_model).
        """
        raw_token = generate_secure_token(32)
        token_hash = hash_token(raw_token)
        now = datetime.now(timezone.utc)
        expire_time = now + timedelta(
            minutes=expires_minutes or settings.EMAIL_VERIFICATION_EXPIRE_MINUTES
        )

        verification_record = VerificationToken(
            faculty_id=faculty_id,
            token_hash=token_hash,
            token_type=token_type,
            expires_at=expire_time,
            is_used=False,
        )
        db.add(verification_record)
        db.commit()
        db.refresh(verification_record)

        logger.info(
            "Created verification token for faculty %s (type=%s, expires_at=%s). Note: External SMTP delivery disabled in current environment.",
            faculty_id,
            token_type,
            expire_time.isoformat(),
        )

        return raw_token, verification_record

    def verify_token(
        self,
        db: Session,
        raw_token: str,
        faculty_id: Optional[uuid.UUID] = None,
    ) -> Tuple[bool, Optional[Faculty], str]:
        """
        Verifies a secure token, checks expiration and single-use,
        and marks faculty account as verified.
        """
        if not raw_token or not raw_token.strip():
            return False, None, "Verification token is required."

        token_hash = hash_token(raw_token.strip())
        now = datetime.now(timezone.utc)

        stmt = select(VerificationToken).where(VerificationToken.token_hash == token_hash)
        if faculty_id:
            stmt = stmt.where(VerificationToken.faculty_id == faculty_id)

        token_record = db.execute(stmt).scalar_one_or_none()

        if not token_record:
            return False, None, "Invalid verification token."

        if token_record.is_used:
            return False, None, "This verification token has already been used."

        if ensure_utc(token_record.expires_at) <= now:
            return False, None, "Verification token has expired. Please request a new verification."

        # Fetch associated faculty
        faculty = db.get(Faculty, token_record.faculty_id)
        if not faculty:
            return False, None, "Associated faculty account not found."

        # Mark token used
        token_record.is_used = True
        token_record.used_at = now

        # Mark faculty verified
        faculty.verification_status = "verified"
        faculty.verified_at = now
        faculty.updated_at = now

        db.commit()
        db.refresh(faculty)

        logger.info("Faculty %s (%s) verified successfully via token.", faculty.id, faculty.institutional_email)
        return True, faculty, "Faculty account verified successfully."

    def verify_by_institution_code(
        self,
        db: Session,
        faculty: Faculty,
        code: str,
    ) -> Tuple[bool, Optional[Faculty], str]:
        """
        Verifies faculty using an institution code.
        """
        result = institution_service.verify_institution_code(code)
        if not result["is_valid"]:
            return False, None, result["reason"]

        now = datetime.now(timezone.utc)
        faculty.verification_status = "verified"
        faculty.verified_at = now
        faculty.updated_at = now
        if not faculty.institution_name and result.get("institution_name"):
            faculty.institution_name = result["institution_name"]
        if not faculty.institution_id and result.get("institution_id"):
            faculty.institution_id = result["institution_id"]

        db.commit()
        db.refresh(faculty)

        logger.info("Faculty %s verified via institution code '%s'.", faculty.id, code)
        return True, faculty, "Faculty accreditation verified successfully via institution code."

    def verify_by_institutional_email(
        self,
        db: Session,
        faculty: Faculty,
        email: Optional[str] = None,
    ) -> Tuple[bool, Optional[Faculty], str]:
        """
        Verifies faculty by evaluating institutional email accreditation domain.
        """
        target_email = email or faculty.institutional_email
        result = institution_service.check_institutional_email(target_email)
        if not result["is_institutional"]:
            return False, None, result["reason"]

        now = datetime.now(timezone.utc)
        faculty.verification_status = "verified"
        faculty.verified_at = now
        faculty.updated_at = now
        if not faculty.institution_name and result.get("institution_name"):
            faculty.institution_name = result["institution_name"]
        if not faculty.institution_id and result.get("institution_id"):
            faculty.institution_id = result["institution_id"]

        db.commit()
        db.refresh(faculty)

        logger.info("Faculty %s verified via institutional email domain '%s'.", faculty.id, target_email)
        return True, faculty, "Faculty accreditation verified successfully via institutional email."


email_verification_service = EmailVerificationService()
