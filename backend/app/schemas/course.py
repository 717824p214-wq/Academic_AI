from typing import Optional, List, Any, Union
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, field_validator


class CourseBase(BaseModel):
    course_code: str = Field(..., alias="courseCode", min_length=1, max_length=50)
    title: str = Field(..., min_length=1, max_length=255)
    department: str = Field(..., min_length=1, max_length=255)
    program: Optional[str] = Field(None, max_length=255)
    semester: Optional[Union[int, str]] = None
    academic_year: Optional[str] = Field(None, alias="academicYear", max_length=50)
    credits: Optional[int] = Field(3, ge=0, le=30)
    description: Optional[str] = None
    syllabus: Optional[str] = None
    status: Optional[str] = Field("active")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @field_validator("course_code", "title", "department", mode="before")
    @classmethod
    def strip_required_strings(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Field cannot be empty or whitespace only")
            return v_stripped
        return v

    @field_validator("semester", mode="before")
    @classmethod
    def format_semester(cls, v):
        if v is not None:
            return str(v).strip()
        return None


class CourseCreateRequest(CourseBase):
    """
    Schema for creating a course.
    Faculty ownership is strictly derived from the authenticated session.
    """
    pass


class CourseUpdateRequest(BaseModel):
    """
    Permitted fields for updating an existing course.
    """
    course_code: Optional[str] = Field(None, alias="courseCode", min_length=1, max_length=50)
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    department: Optional[str] = Field(None, min_length=1, max_length=255)
    program: Optional[str] = Field(None, max_length=255)
    semester: Optional[Union[int, str]] = None
    academic_year: Optional[str] = Field(None, alias="academicYear", max_length=50)
    credits: Optional[int] = Field(None, ge=0, le=30)
    description: Optional[str] = None
    syllabus: Optional[str] = None
    status: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("course_code", "title", "department", mode="before")
    @classmethod
    def strip_strings(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v):
        if v is not None and v not in ["active", "archived"]:
            raise ValueError("Status must be either 'active' or 'archived'")
        return v


class CourseResponse(BaseModel):
    """
    Course response representation matching the frontend Course interface in src/types/course.ts.
    Includes empty arrays for modular B5 curriculum relationships (units, outcomes, references).
    """
    id: str
    facultyId: str
    courseCode: str
    title: str
    department: str
    program: Optional[str] = None
    semester: Optional[Union[int, str]] = None
    academicYear: Optional[str] = None
    credits: Optional[int] = 3
    description: Optional[str] = None
    syllabus: Optional[str] = None
    units: List[Any] = Field(default_factory=list)
    courseOutcomes: List[Any] = Field(default_factory=list)
    references: List[Any] = Field(default_factory=list)
    customResources: List[Any] = Field(default_factory=list)
    status: str
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_course(cls, course) -> "CourseResponse":
        units_data = []
        if hasattr(course, "units") and course.units:
            from app.schemas.course_structure import UnitResponse
            units_data = [UnitResponse.from_orm_unit(u) for u in course.units]

        outcomes_data = []
        if hasattr(course, "course_outcomes") and course.course_outcomes:
            from app.schemas.course_structure import CourseOutcomeResponse
            outcomes_data = [CourseOutcomeResponse.from_orm_outcome(o) for o in course.course_outcomes]

        refs_data = []
        if hasattr(course, "references") and course.references:
            from app.schemas.course_structure import CourseReferenceResponse
            refs_data = [CourseReferenceResponse.from_orm_reference(r) for r in course.references]

        resources_data = []
        if hasattr(course, "resources") and course.resources:
            from app.schemas.course_structure import CourseResourceResponse
            resources_data = [CourseResourceResponse.from_orm_resource(r) for r in course.resources]

        return cls(
            id=str(course.id),
            facultyId=str(course.faculty_id),
            courseCode=course.course_code,
            title=course.title,
            department=course.department,
            program=course.program,
            semester=course.semester,
            academicYear=course.academic_year,
            credits=course.credits,
            description=course.description,
            syllabus=course.syllabus,
            units=units_data,
            courseOutcomes=outcomes_data,
            references=refs_data,
            customResources=resources_data,
            status=course.status,
            createdAt=course.created_at.isoformat() if isinstance(course.created_at, datetime) else str(course.created_at),
            updatedAt=course.updated_at.isoformat() if isinstance(course.updated_at, datetime) else str(course.updated_at),
        )


class CourseListResponse(BaseModel):
    """
    Paginated course listing response.
    """
    items: List[CourseResponse]
    total: int
    page: int
    pageSize: int = Field(..., alias="pageSize")
    activeCount: int = Field(..., alias="activeCount")
    archivedCount: int = Field(..., alias="archivedCount")

    model_config = ConfigDict(populate_by_name=True)
