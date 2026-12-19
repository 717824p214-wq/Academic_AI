import uuid
from datetime import datetime
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.refresh_token import RefreshToken
    from app.models.verification_token import VerificationToken
    from app.models.faculty_settings import FacultySettings
    from app.models.notification import Notification
    from app.models.course import Course
    from app.models.source_document import SourceDocument
    from app.models.content import Content


class Faculty(BaseModel):
    """
    Faculty database model representing accredited faculty members in EduGen.
    System is faculty-only (no student accounts).
    """
    __tablename__ = "faculties"

    # Personal & Academic Identification
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    institutional_email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    contact_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    institution_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    institution_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    department: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    designation: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    faculty_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)  # Institutional Employee/Faculty ID
    phone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    avatar: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    # Authentication & Security
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)  # pending | verified
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Relationships
    refresh_tokens: Mapped[List["RefreshToken"]] = relationship(
        "RefreshToken",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    verification_tokens: Mapped[List["VerificationToken"]] = relationship(
        "VerificationToken",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    settings: Mapped[Optional["FacultySettings"]] = relationship(
        "FacultySettings",
        back_populates="faculty",
        uselist=False,
        cascade="all, delete-orphan",
        lazy="joined",
    )
    notifications: Mapped[List["Notification"]] = relationship(
        "Notification",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    courses: Mapped[List["Course"]] = relationship(
        "Course",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    source_documents: Mapped[List["SourceDocument"]] = relationship(
        "SourceDocument",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    contents: Mapped[List["Content"]] = relationship(
        "Content",
        back_populates="faculty",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def is_verified(self) -> bool:
        return self.verification_status == "verified"
