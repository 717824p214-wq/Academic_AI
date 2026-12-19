import uuid
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Integer, Text, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.topic import Topic


class CourseUnit(BaseModel):
    """
    Represents a curricular unit within a faculty's course.
    Units contain sequenced topics and are ordered sequentially via unit_number.
    """
    __tablename__ = "course_units"

    course_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    unit_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    course: Mapped["Course"] = relationship("Course", back_populates="units")
    topics: Mapped[List["Topic"]] = relationship(
        "Topic",
        back_populates="unit",
        cascade="all, delete-orphan",
        order_by="Topic.order_index",
        lazy="selectin",
    )

    __table_args__ = (
        Index("ix_course_units_course_order", "course_id", "unit_number"),
    )
