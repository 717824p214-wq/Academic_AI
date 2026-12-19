from typing import Optional
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_validator
from app.schemas.faculty import FacultyResponse


class FacultyRegisterRequest(BaseModel):
    """
    Registration payload submitted by faculty members.
    Supports camelCase matching existing frontend SignupData interface.
    """
    full_name: str = Field(..., alias="fullName", min_length=2, max_length=255)
    institutional_email: EmailStr = Field(..., alias="institutionalEmail")
    contact_email: Optional[EmailStr] = Field(None, alias="contactEmail")
    institution_id: Optional[str] = Field("inst-1", alias="institutionId")
    institution_name: Optional[str] = Field("Demo Institute of Technology", alias="institutionName")
    department: str = Field(default="Computer Science & Engineering", min_length=2)
    designation: str = Field(default="Assistant Professor", min_length=2)
    faculty_id: str = Field(default="FAC-001", alias="facultyId", min_length=1)
    phone: Optional[str] = None
    password: str = Field(..., min_length=8)
    confirm_password: Optional[str] = Field(None, alias="confirmPassword")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("institutional_email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v


class FacultyLoginRequest(BaseModel):
    """
    Login credentials submitted by faculty members.
    Accepts both institutionalEmail and email for client convenience.
    """
    institutional_email: EmailStr = Field(..., alias="institutionalEmail")
    password: str = Field(..., min_length=1)
    remember_me: Optional[bool] = Field(False, alias="rememberMe")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("institutional_email", mode="before")
    @classmethod
    def handle_email_aliases(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v


class TokenResponse(BaseModel):
    """
    Standard OAuth2 / JWT token response.
    Includes both short-lived access token and refresh token.
    """
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: FacultyResponse


class RefreshTokenRequest(BaseModel):
    """Payload to exchange a refresh token for a fresh access token."""
    refresh_token: str = Field(..., alias="refreshToken")

    model_config = ConfigDict(populate_by_name=True)


class LogoutRequest(BaseModel):
    """Optional payload to explicitly specify the refresh token to revoke."""
    refresh_token: Optional[str] = Field(None, alias="refreshToken")

    model_config = ConfigDict(populate_by_name=True)


class VerificationRequest(BaseModel):
    """
    Faculty accreditation verification request.
    Supports email domain check or institution code check (aligned with VerificationPayload).
    """
    method: str = Field(default="email")  # 'email' | 'code'
    email: Optional[str] = None
    code: Optional[str] = None
    token: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)


class VerificationResponse(BaseModel):
    """Response returned upon successful accreditation verification."""
    user: FacultyResponse
    message: str
    verification_status: str = Field(..., alias="verificationStatus")

    model_config = ConfigDict(populate_by_name=True)
