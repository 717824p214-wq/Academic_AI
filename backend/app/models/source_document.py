import uuid
from datetime import datetime, timezone
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Integer, BigInteger, Text, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty
    from app.models.course import Course
    from app.models.document_chunk import DocumentChunk
from typing import List


class SourceDocument(BaseModel):
    """
    SourceDocument database model representing faculty-owned academic reference
    and syllabus PDF documents.
    Each source document is owned by a single faculty member, with an optional
    association with one of that faculty's courses.
    """
    __tablename__ = "source_documents"

    # Faculty ownership (required, cascades delete when faculty account deleted)
    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Optional course association (null on course delete so document is preserved)
    course_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # File identity and metadata
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_type: Mapped[str] = mapped_column(String(50), default="pdf", nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), default="application/pdf", nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)

    # Storage key internal abstraction (e.g. faculty/{faculty_id}/documents/{uuid}.pdf)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)

    # SHA-256 Checksum calculated server-side
    checksum_sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)

    # Document purpose and description
    purpose: Mapped[str] = mapped_column(String(100), default="general_academic_source", nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Document status: 'uploaded' | 'active' | 'deleted' (No fake AI status)
    status: Mapped[str] = mapped_column(String(50), default="active", nullable=False, index=True)

    # Timezone-aware timestamp aliases
    @property
    def uploaded_at(self) -> datetime:
        return self.created_at

    # Relationships
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="source_documents")
    course: Mapped[Optional["Course"]] = relationship("Course", back_populates="source_documents")
    chunks: Mapped[List["DocumentChunk"]] = relationship("DocumentChunk", back_populates="source_document", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_source_documents_faculty_status", "faculty_id", "status"),
        Index("ix_source_documents_faculty_course", "faculty_id", "course_id"),
        Index("ix_source_documents_uploaded_at", "created_at"),
    )
