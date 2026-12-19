import uuid
from typing import Optional, Dict, Any, TYPE_CHECKING
from sqlalchemy import (
    String,
    Integer,
    Text,
    ForeignKey,
    Index,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.content import Content
    from app.models.faculty import Faculty


class ContentVersion(BaseModel):
    """
    SQLAlchemy ContentVersion model representing immutable historical snapshots
    of academic content.
    """
    __tablename__ = "content_versions"

    # Foreign Keys
    content_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("contents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Version Tracking
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, index=True)

    # Historical Attributes
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="draft", nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    difficulty: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    bloom_level: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    language: Mapped[str] = mapped_column(String(50), default="English", nullable=False)
    question_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # Historical JSONB Payloads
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

    # Relationships
    content: Mapped["Content"] = relationship("Content", back_populates="versions")
    faculty: Mapped["Faculty"] = relationship("Faculty")

    __table_args__ = (
        UniqueConstraint("content_id", "version_number", name="uq_content_versions_content_version"),
        Index("ix_content_versions_content_created", "content_id", "created_at"),
    )
