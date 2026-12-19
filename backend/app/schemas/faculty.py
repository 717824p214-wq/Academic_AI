from typing import Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_validator


class FacultyBase(BaseModel):
    full_name: str = Field(..., alias="fullName")
    institutional_email: str = Field(..., alias="institutionalEmail")
    contact_email: Optional[str] = Field(None, alias="contactEmail")
    institution_id: Optional[str] = Field(None, alias="institutionId")
    institution_name: Optional[str] = Field(None, alias="institutionName")
    department: Optional[str] = None
    designation: Optional[str] = None
    faculty_id: Optional[str] = Field(None, alias="facultyId")
    phone: Optional[str] = None
    avatar: Optional[str] = None

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class FacultyResponse(BaseModel):
    """
    Safe faculty profile response schema.
    Compatible with frontend Faculty interface in src/types/faculty.ts.
    Never exposes passwords, hashes, or security tokens.
    """
    id: str
    fullName: str
    institutionalEmail: str
    contactEmail: Optional[str] = None
    institutionId: Optional[str] = None
    institutionName: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    facultyId: Optional[str] = None
    phone: Optional[str] = None
    avatar: Optional[str] = None
    verificationStatus: str
    verifiedAt: Optional[str] = None
    isActive: bool
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_faculty(cls, faculty) -> "FacultyResponse":
        return cls(
            id=str(faculty.id),
            fullName=faculty.full_name,
            institutionalEmail=faculty.institutional_email,
            contactEmail=faculty.contact_email,
            institutionId=faculty.institution_id or "inst-1",
            institutionName=faculty.institution_name or "Demo Institute of Technology",
            department=faculty.department,
            designation=faculty.designation,
            facultyId=faculty.faculty_id,
            phone=faculty.phone,
            avatar=faculty.avatar,
            verificationStatus=faculty.verification_status,
            verifiedAt=faculty.verified_at.isoformat() if faculty.verified_at else None,
            isActive=faculty.is_active,
            createdAt=faculty.created_at.isoformat() if isinstance(faculty.created_at, datetime) else str(faculty.created_at),
            updatedAt=faculty.updated_at.isoformat() if isinstance(faculty.updated_at, datetime) else str(faculty.updated_at),
        )


class FacultyProfileUpdateRequest(BaseModel):
    """
    Permitted fields for normal faculty profile updates.
    Institutional email, faculty ID, and verification status are strictly immutable via this route.
    """
    full_name: Optional[str] = Field(None, alias="fullName", min_length=2, max_length=255)
    contact_email: Optional[EmailStr] = Field(None, alias="contactEmail")
    phone: Optional[str] = Field(None, max_length=50)
    department: Optional[str] = Field(None, min_length=2, max_length=255)
    designation: Optional[str] = Field(None, min_length=2, max_length=100)
    avatar: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("full_name", "department", "designation", "phone", mode="before")
    @classmethod
    def strip_whitespace(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v


class NotificationPreferencesSchema(BaseModel):
    email_notifications: bool = Field(True, alias="emailNotifications")
    content_generation_notifications: bool = Field(True, alias="contentGenerationNotifications")
    assessment_notifications: bool = Field(True, alias="assessmentNotifications")
    system_notifications: bool = Field(True, alias="systemNotifications")

    model_config = ConfigDict(populate_by_name=True)


class AcademicPreferencesSchema(BaseModel):
    default_difficulty: str = Field("medium", alias="defaultDifficulty")
    default_content_language: str = Field("English", alias="defaultContentLanguage")
    default_question_style: str = Field("bloom-aligned", alias="defaultQuestionStyle")
    enable_bloom_taxonomy_tags: bool = Field(True, alias="enableBloomTaxonomyTags")
    auto_save_drafts: bool = Field(True, alias="autoSaveDrafts")

    model_config = ConfigDict(populate_by_name=True)


class FacultySettingsResponse(BaseModel):
    """
    Frontend-compatible faculty settings representation matching FacultySettings in src/types/settings.ts.
    """
    theme: str = "light"
    notifications: NotificationPreferencesSchema
    academic: AcademicPreferencesSchema

    model_config = ConfigDict(populate_by_name=True)

    @classmethod
    def from_orm_settings(cls, s) -> "FacultySettingsResponse":
        return cls(
            theme=s.theme,
            notifications=NotificationPreferencesSchema(
                emailNotifications=s.email_notifications,
                contentGenerationNotifications=s.content_generation_notifications,
                assessmentNotifications=s.assessment_notifications,
                systemNotifications=s.system_notifications,
            ),
            academic=AcademicPreferencesSchema(
                defaultDifficulty=s.default_difficulty,
                defaultContentLanguage=s.default_content_language,
                defaultQuestionStyle=s.default_question_style,
                enableBloomTaxonomyTags=s.enable_bloom_taxonomy_tags,
                autoSaveDrafts=s.auto_save_drafts,
            ),
        )


class FacultySettingsUpdateRequest(BaseModel):
    theme: Optional[str] = None
    notifications: Optional[Dict[str, Any]] = None
    academic: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("theme")
    @classmethod
    def validate_theme(cls, v):
        if v is not None and v not in ["light", "dark", "system"]:
            raise ValueError("Theme must be one of: 'light', 'dark', 'system'")
        return v

