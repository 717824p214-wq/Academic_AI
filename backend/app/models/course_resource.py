import uuid
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Integer, Text, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.course import Course

VALID_RESOURCE_TYPES = [
    "document",
    "link",
    "notes",
    "website",
    "article",
    "video",
    "other",
]


class CourseResource(BaseModel):
    """
    Represents metadata/link-based learning resources associated with a course.
    """
    __tablename__ = "course_resources"

    course_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(255), nullable=False)
    type: Mapped[str] = mapped_column(String(50), default="document", nullable=False)
    url: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Relationship
    course: Mapped["Course"] = relationship("Course", back_populates="resources")

    __table_args__ = (
        Index("ix_course_resources_course_order", "course_id", "order_index"),
    )
