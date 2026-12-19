import uuid
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Integer, Float, Text, ForeignKey, Index, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.course_unit import CourseUnit


class Topic(BaseModel):
    """
    Represents an instructional topic under a specific CourseUnit.
    Topics maintain sequenced ordering within their parent unit.
    """
    __tablename__ = "topics"

    unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("course_units.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    estimated_hours: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    learning_objectives: Mapped[Optional[List[str]]] = mapped_column(JSON, default=list, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Relationship
    unit: Mapped["CourseUnit"] = relationship("CourseUnit", back_populates="topics")

    __table_args__ = (
        Index("ix_topics_unit_order", "unit_id", "order_index"),
    )
