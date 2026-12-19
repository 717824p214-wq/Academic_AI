import uuid
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Integer, Text, ForeignKey, UniqueConstraint, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty
    from app.models.course_unit import CourseUnit
    from app.models.course_outcome import CourseOutcome
    from app.models.course_reference import CourseReference
    from app.models.course_resource import CourseResource
    from app.models.source_document import SourceDocument
    from app.models.content import Content


class Course(BaseModel):
    """
    Course database model representing faculty-owned academic courses and curricula.
    Each course belongs to exactly one faculty member.
    """
    __tablename__ = "courses"

    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    course_code: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    department: Mapped[str] = mapped_column(String(255), nullable=False)
    program: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    semester: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    academic_year: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    credits: Mapped[Optional[int]] = mapped_column(Integer, default=3, nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    syllabus: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False, index=True)

    # Relationships
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="courses")
    units: Mapped[List["CourseUnit"]] = relationship(
        "CourseUnit",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="CourseUnit.unit_number",
        lazy="selectin",
    )
    course_outcomes: Mapped[List["CourseOutcome"]] = relationship(
        "CourseOutcome",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="CourseOutcome.order_index",
        lazy="selectin",
    )
    references: Mapped[List["CourseReference"]] = relationship(
        "CourseReference",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="CourseReference.order_index",
        lazy="selectin",
    )
    resources: Mapped[List["CourseResource"]] = relationship(
        "CourseResource",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="CourseResource.order_index",
        lazy="selectin",
    )
    source_documents: Mapped[List["SourceDocument"]] = relationship(
        "SourceDocument",
        back_populates="course",
        lazy="selectin",
    )
    contents: Mapped[List["Content"]] = relationship(
        "Content",
        back_populates="course",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    __table_args__ = (
        UniqueConstraint("faculty_id", "course_code", name="uq_faculty_course_code"),
        Index("ix_courses_faculty_status", "faculty_id", "status"),
    )
