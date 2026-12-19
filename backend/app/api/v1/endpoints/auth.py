import logging
from typing import Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.dependencies.database import get_db
from app.dependencies.auth import (
    get_current_faculty,
    get_current_active_faculty,
    oauth2_scheme,
    oauth2_scheme_optional,
)
from app.models.faculty import Faculty
from app.schemas.auth import (
    FacultyRegisterRequest,
    FacultyLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    LogoutRequest,
    VerificationRequest,
    VerificationResponse,
)
from app.schemas.faculty import FacultyResponse
from app.services.auth_service import auth_service
from app.services.email_verification_service import email_verification_service
from app.services.institution_service import institution_service

logger = logging.getLogger("edugen.auth_endpoints")

router = APIRouter(prefix="/auth", tags=["Faculty Authentication & Verification"])


@router.post(
    "/register",
    response_model=FacultyResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register New Faculty Account",
    description="Registers an accredited faculty member with secure Argon2 password hashing and initial verification state.",
)
@router.post(
    "/signup",
    response_model=FacultyResponse,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False,
)
def register(
    payload: FacultyRegisterRequest,
    db: Session = Depends(get_db),
) -> FacultyResponse:
    """
    Registers a new faculty member account.
    Validates institutional email domain, password strength, and persists secure record.
    """
    faculty = auth_service.register_faculty(db, payload)
    return FacultyResponse.from_orm_faculty(faculty)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Faculty Login",
    description="Authenticates a faculty member and returns a JWT access token and refresh token.",
)
def login(
    payload: FacultyLoginRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """
    Authenticates faculty credentials.
    Returns access token, refresh token, and user profile information.
    """
    faculty = auth_service.authenticate_faculty(
        db, payload.institutional_email, payload.password
    )
    session_data = auth_service.create_session(db, faculty)
    return TokenResponse(**session_data)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Refresh Access Token",
    description="Exchanges an unrevoked, unexpired refresh token for a newly rotated token pair.",
)
def refresh_token(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """
    Rotates the provided refresh token and generates a new access token.
    """
    session_data = auth_service.refresh_session(db, payload.refresh_token)
    return TokenResponse(**session_data)


@router.post(
    "/logout",
    summary="Faculty Logout",
    description="Revokes the faculty refresh token session on the server.",
)
def logout(
    payload: Optional[LogoutRequest] = None,
    current_faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Invalidates server-side refresh sessions for the current authenticated faculty member.
    """
    raw_token = payload.refresh_token if payload else None
    auth_service.logout(db, current_faculty.id, raw_token)
    return {
        "success": True,
        "message": "Successfully logged out and revoked active session.",
    }


@router.post(
    "/verify-email",
    response_model=VerificationResponse,
    summary="Verify Faculty Email Accreditation",
    description="Verifies faculty accreditation via institutional email domain or verification token.",
)
@router.post(
    "/verify",
    response_model=VerificationResponse,
    summary="Verify Faculty Accreditation (Email or Code)",
    description="Supports both email domain verification and institution code verification (EDUGEN2026).",
)
def verify_faculty(
    payload: VerificationRequest,
    token: Optional[str] = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> VerificationResponse:
    """
    Validates faculty accreditation using either:
    1. Secret verification token (from email link)
    2. Institutional accreditation code (e.g. EDUGEN2026, DIT-TECH)
    3. Institutional email domain evaluation (.edu, .ac.in)
    """
    target_faculty: Optional[Faculty] = None

    # Try resolving faculty from current JWT token if available
    if token:
        try:
            target_faculty = get_current_faculty(token=token, db=db)
        except Exception:
            target_faculty = None

    # If no authenticated session, attempt resolution from email in payload
    if not target_faculty and payload.email:
        target_faculty = db.execute(
            select(Faculty).where(Faculty.institutional_email == payload.email.strip().lower())
        ).scalar_one_or_none()

    # 1. Verification by token link
    if payload.token:
        success, faculty, msg = email_verification_service.verify_token(
            db, payload.token, target_faculty.id if target_faculty else None
        )
        if not success or not faculty:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
        return VerificationResponse(
            user=FacultyResponse.from_orm_faculty(faculty),
            message=msg,
            verificationStatus=faculty.verification_status,
        )

    # 2. Verification by Institution Code
    if payload.method == "code" or payload.code:
        if not payload.code:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Institution code is required.")
        if not target_faculty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Faculty account could not be identified. Please provide institutional email or log in.",
            )
        success, faculty, msg = email_verification_service.verify_by_institution_code(
            db, target_faculty, payload.code
        )
        if not success or not faculty:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
        return VerificationResponse(
            user=FacultyResponse.from_orm_faculty(faculty),
            message=msg,
            verificationStatus=faculty.verification_status,
        )

    # 3. Verification by Institutional Email Domain Check
    if payload.method == "email" or payload.email:
        if not target_faculty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Faculty account not identified. Please provide your registered institutional email.",
            )
        success, faculty, msg = email_verification_service.verify_by_institutional_email(
            db, target_faculty, payload.email
        )
        if not success or not faculty:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
        return VerificationResponse(
            user=FacultyResponse.from_orm_faculty(faculty),
            message=msg,
            verificationStatus=faculty.verification_status,
        )

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Please provide an institution code or institutional email for verification.",
    )


@router.get(
    "/me",
    response_model=FacultyResponse,
    summary="Get Current Authenticated Faculty Profile",
    description="Returns the profile information of the currently authenticated faculty member.",
)
def get_me(
    current_faculty: Faculty = Depends(get_current_active_faculty),
) -> FacultyResponse:
    """
    Retrieves safe profile information for the authenticated faculty member.
    Never exposes passwords, hashes, or security secrets.
    """
    return FacultyResponse.from_orm_faculty(current_faculty)
