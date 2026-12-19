import uuid
from typing import TYPE_CHECKING
from sqlalchemy import String, Integer, Text, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.course import Course

VALID_BLOOM_LEVELS = [
    "Remember",
    "Understand",
    "Apply",
    "Analyze",
    "Evaluate",
    "Create",
]


class CourseOutcome(BaseModel):
    """
    Represents an intended Course Outcome (e.g., CO1, CO2) with aligned Bloom's Taxonomy level.
    """
    __tablename__ = "course_outcomes"

    course_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    code: Mapped[str] = mapped_column(String(50), nullable=False)  # e.g., 'CO1', 'CO2'
    description: Mapped[str] = mapped_column(Text, nullable=False)
    bloom_level: Mapped[str] = mapped_column(String(50), default="Understand", nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Relationship
    course: Mapped["Course"] = relationship("Course", back_populates="course_outcomes")

    __table_args__ = (
        Index("ix_course_outcomes_course_order", "course_id", "order_index"),
    )
