import uuid
from typing import TYPE_CHECKING
from sqlalchemy import String, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty


class FacultySettings(BaseModel):
    """
    Faculty preferences and workspace settings.
    One-to-one relationship with Faculty.
    """
    __tablename__ = "faculty_settings"

    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )

    # Appearance
    theme: Mapped[str] = mapped_column(String(20), default="light", nullable=False)

    # Notification Preferences
    email_notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    content_generation_notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    assessment_notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    system_notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Academic Preferences
    default_difficulty: Mapped[str] = mapped_column(String(20), default="medium", nullable=False)
    default_content_language: Mapped[str] = mapped_column(String(50), default="English", nullable=False)
    default_question_style: Mapped[str] = mapped_column(String(50), default="bloom-aligned", nullable=False)
    enable_bloom_taxonomy_tags: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    auto_save_drafts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Relationship
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="settings")
