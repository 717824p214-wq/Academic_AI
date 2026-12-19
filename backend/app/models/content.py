import uuid
from typing import Optional, List, Dict, Any, TYPE_CHECKING
from sqlalchemy import (
    String,
    Integer,
    Text,
    ForeignKey,
    Index,
    JSON,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty
    from app.models.course import Course
    from app.models.content_version import ContentVersion


class Content(BaseModel):
    """
    SQLAlchemy Content model representing academic content artifacts
    (MCQ, Assessment, Activity, Learning Material).
    """
    __tablename__ = "contents"

    # Foreign Keys
    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Core Attributes
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(50), default="draft", nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Pedagogical Attributes
    difficulty: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    bloom_level: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    language: Mapped[str] = mapped_column(String(50), default="English", nullable=False)
    question_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # JSONB Payloads
    generation_config: Mapped[Dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        default=dict,
        nullable=False,
    )
    content_data: Mapped[Dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        default=dict,
        nullable=False,
    )

    # Versioning
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Relationships
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="contents")
    course: Mapped["Course"] = relationship("Course", back_populates="contents")
    versions: Mapped[List["ContentVersion"]] = relationship(
        "ContentVersion",
        back_populates="content",
        cascade="all, delete-orphan",
        order_by="ContentVersion.version_number.desc()",
    )

    __table_args__ = (
        Index("ix_contents_faculty_status", "faculty_id", "status"),
        Index("ix_contents_faculty_type", "faculty_id", "content_type"),
        Index("ix_contents_faculty_course", "faculty_id", "course_id"),
        Index("ix_contents_faculty_created", "faculty_id", "created_at"),
    )

