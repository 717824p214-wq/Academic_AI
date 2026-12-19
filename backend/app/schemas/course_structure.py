from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, field_validator

from app.models.course_outcome import VALID_BLOOM_LEVELS
from app.models.course_reference import VALID_REFERENCE_TYPES
from app.models.course_resource import VALID_RESOURCE_TYPES


# =====================================================================
# Topic Schemas
# =====================================================================

class TopicBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    estimated_hours: Optional[float] = Field(None, alias="estimatedHours", ge=0)
    learning_objectives: Optional[List[str]] = Field(default_factory=list, alias="learningObjectives")
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Title cannot be empty")
            return v_stripped
        return v


class TopicCreateRequest(TopicBase):
    pass


class TopicUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    estimated_hours: Optional[float] = Field(None, alias="estimatedHours", ge=0)
    learning_objectives: Optional[List[str]] = Field(None, alias="learningObjectives")
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v


class TopicResponse(BaseModel):
    id: str
    unitId: str
    title: str
    description: Optional[str] = None
    estimatedHours: Optional[float] = None
    learningObjectives: List[str] = Field(default_factory=list)
    orderIndex: int
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @classmethod
    def from_orm_topic(cls, topic) -> "TopicResponse":
        return cls(
            id=str(topic.id),
            unitId=str(topic.unit_id),
            title=topic.title,
            description=topic.description,
            estimatedHours=topic.estimated_hours,
            learningObjectives=topic.learning_objectives or [],
            orderIndex=topic.order_index,
            createdAt=topic.created_at.isoformat() if isinstance(topic.created_at, datetime) else str(topic.created_at),
            updatedAt=topic.updated_at.isoformat() if isinstance(topic.updated_at, datetime) else str(topic.updated_at),
        )


# =====================================================================
# Unit Schemas
# =====================================================================

class UnitBase(BaseModel):
    unit_number: Optional[int] = Field(None, alias="unitNumber", ge=1)
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Unit title cannot be empty")
            return v_stripped
        return v


class UnitCreateRequest(UnitBase):
    pass


class UnitUpdateRequest(BaseModel):
    unit_number: Optional[int] = Field(None, alias="unitNumber", ge=1)
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v


class UnitResponse(BaseModel):
    id: str
    courseId: str
    unitNumber: int
    title: str
    description: Optional[str] = None
    topics: List[TopicResponse] = Field(default_factory=list)
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @classmethod
    def from_orm_unit(cls, unit) -> "UnitResponse":
        return cls(
            id=str(unit.id),
            courseId=str(unit.course_id),
            unitNumber=unit.unit_number,
            title=unit.title,
            description=unit.description,
            topics=[TopicResponse.from_orm_topic(t) for t in (unit.topics or [])],
            createdAt=unit.created_at.isoformat() if isinstance(unit.created_at, datetime) else str(unit.created_at),
            updatedAt=unit.updated_at.isoformat() if isinstance(unit.updated_at, datetime) else str(unit.updated_at),
        )


# =====================================================================
# Course Outcome Schemas
# =====================================================================

class CourseOutcomeBase(BaseModel):
    code: Optional[str] = Field(None, max_length=50)
    description: str = Field(..., min_length=1)
    bloom_level: Optional[str] = Field("Understand", alias="bloomLevel")
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("description", mode="before")
    @classmethod
    def strip_desc(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Course outcome description cannot be empty")
            return v_stripped
        return v

    @field_validator("bloom_level")
    @classmethod
    def validate_bloom_level(cls, v):
        if v is not None:
            # Case-insensitive match against VALID_BLOOM_LEVELS
            matched = next((level for level in VALID_BLOOM_LEVELS if level.lower() == v.strip().lower()), None)
            if not matched:
                raise ValueError(
                    f"Invalid Bloom's taxonomy level '{v}'. Valid levels are: {', '.join(VALID_BLOOM_LEVELS)}"
                )
            return matched
        return "Understand"


class CourseOutcomeCreateRequest(CourseOutcomeBase):
    pass


class CourseOutcomeUpdateRequest(BaseModel):
    code: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, min_length=1)
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("description", mode="before")
    @classmethod
    def strip_desc(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v

    @field_validator("bloom_level")
    @classmethod
    def validate_bloom_level(cls, v):
        if v is not None:
            matched = next((level for level in VALID_BLOOM_LEVELS if level.lower() == v.strip().lower()), None)
            if not matched:
                raise ValueError(
                    f"Invalid Bloom's taxonomy level '{v}'. Valid levels are: {', '.join(VALID_BLOOM_LEVELS)}"
                )
            return matched
        return None


class CourseOutcomeResponse(BaseModel):
    id: str
    courseId: str
    code: str
    description: str
    bloomLevel: str
    orderIndex: int
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @classmethod
    def from_orm_outcome(cls, outcome) -> "CourseOutcomeResponse":
        return cls(
            id=str(outcome.id),
            courseId=str(outcome.course_id),
            code=outcome.code,
            description=outcome.description,
            bloomLevel=outcome.bloom_level,
            orderIndex=outcome.order_index,
            createdAt=outcome.created_at.isoformat() if isinstance(outcome.created_at, datetime) else str(outcome.created_at),
            updatedAt=outcome.updated_at.isoformat() if isinstance(outcome.updated_at, datetime) else str(outcome.updated_at),
        )


# =====================================================================
# Course Reference Schemas
# =====================================================================

class CourseReferenceBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    author: Optional[str] = Field(None, max_length=255)
    type: Optional[str] = Field("book", max_length=50)
    url: Optional[str] = Field(None, max_length=1000)
    description: Optional[str] = None
    publisher: Optional[str] = Field(None, max_length=255)
    year: Optional[int] = Field(None, ge=1000, le=2100)
    edition: Optional[str] = Field(None, max_length=100)
    isbn: Optional[str] = Field(None, max_length=50)
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Reference title cannot be empty")
            return v_stripped
        return v

    @field_validator("type")
    @classmethod
    def validate_type(cls, v):
        if v is not None:
            v_lower = v.strip().lower()
            if v_lower not in VALID_REFERENCE_TYPES:
                raise ValueError(
                    f"Invalid reference type '{v}'. Allowed types are: {', '.join(VALID_REFERENCE_TYPES)}"
                )
            return v_lower
        return "book"


class CourseReferenceCreateRequest(CourseReferenceBase):
    pass


class CourseReferenceUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    author: Optional[str] = Field(None, max_length=255)
    type: Optional[str] = Field(None, max_length=50)
    url: Optional[str] = Field(None, max_length=1000)
    description: Optional[str] = None
    publisher: Optional[str] = Field(None, max_length=255)
    year: Optional[int] = Field(None, ge=1000, le=2100)
    edition: Optional[str] = Field(None, max_length=100)
    isbn: Optional[str] = Field(None, max_length=50)
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v

    @field_validator("type")
    @classmethod
    def validate_type(cls, v):
        if v is not None:
            v_lower = v.strip().lower()
            if v_lower not in VALID_REFERENCE_TYPES:
                raise ValueError(
                    f"Invalid reference type '{v}'. Allowed types are: {', '.join(VALID_REFERENCE_TYPES)}"
                )
            return v_lower
        return None


class CourseReferenceResponse(BaseModel):
    id: str
    courseId: str
    title: str
    author: Optional[str] = None
    type: str
    url: Optional[str] = None
    description: Optional[str] = None
    publisher: Optional[str] = None
    year: Optional[int] = None
    edition: Optional[str] = None
    isbn: Optional[str] = None
    orderIndex: int
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @classmethod
    def from_orm_reference(cls, ref) -> "CourseReferenceResponse":
        return cls(
            id=str(ref.id),
            courseId=str(ref.course_id),
            title=ref.title,
            author=ref.author,
            type=ref.type,
            url=ref.url,
            description=ref.description,
            publisher=ref.publisher,
            year=ref.year,
            edition=ref.edition,
            isbn=ref.isbn,
            orderIndex=ref.order_index,
            createdAt=ref.created_at.isoformat() if isinstance(ref.created_at, datetime) else str(ref.created_at),
            updatedAt=ref.updated_at.isoformat() if isinstance(ref.updated_at, datetime) else str(ref.updated_at),
        )


# =====================================================================
# Course Resource Schemas
# =====================================================================

class CourseResourceBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    type: Optional[str] = Field("document", max_length=50)
    url: Optional[str] = Field(None, max_length=1000)
    description: Optional[str] = None
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            if not v_stripped:
                raise ValueError("Resource title cannot be empty")
            return v_stripped
        return v

    @field_validator("type")
    @classmethod
    def validate_type(cls, v):
        if v is not None:
            v_lower = v.strip().lower()
            if v_lower not in VALID_RESOURCE_TYPES:
                raise ValueError(
                    f"Invalid resource type '{v}'. Allowed types are: {', '.join(VALID_RESOURCE_TYPES)}"
                )
            return v_lower
        return "document"


class CourseResourceCreateRequest(CourseResourceBase):
    pass


class CourseResourceUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    type: Optional[str] = Field(None, max_length=50)
    url: Optional[str] = Field(None, max_length=1000)
    description: Optional[str] = None
    order_index: Optional[int] = Field(None, alias="orderIndex")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, v):
        if isinstance(v, str):
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return v

    @field_validator("type")
    @classmethod
    def validate_type(cls, v):
        if v is not None:
            v_lower = v.strip().lower()
            if v_lower not in VALID_RESOURCE_TYPES:
                raise ValueError(
                    f"Invalid resource type '{v}'. Allowed types are: {', '.join(VALID_RESOURCE_TYPES)}"
                )
            return v_lower
        return None


class CourseResourceResponse(BaseModel):
    id: str
    courseId: str
    title: str
    type: str
    url: Optional[str] = None
    description: Optional[str] = None
    orderIndex: int
    createdAt: str
    updatedAt: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @classmethod
    def from_orm_resource(cls, res) -> "CourseResourceResponse":
        return cls(
            id=str(res.id),
            courseId=str(res.course_id),
            title=res.title,
            type=res.type,
            url=res.url,
            description=res.description,
            orderIndex=res.order_index,
            createdAt=res.created_at.isoformat() if isinstance(res.created_at, datetime) else str(res.created_at),
            updatedAt=res.updated_at.isoformat() if isinstance(res.updated_at, datetime) else str(res.updated_at),
        )


# =====================================================================
# Reorder Request Schemas
# =====================================================================

class UnitReorderRequest(BaseModel):
    unit_ids: List[str] = Field(..., alias="unitIds", min_length=1)
    model_config = ConfigDict(populate_by_name=True)


class TopicReorderRequest(BaseModel):
    topic_ids: List[str] = Field(..., alias="topicIds", min_length=1)
    model_config = ConfigDict(populate_by_name=True)


class OutcomeReorderRequest(BaseModel):
    outcome_ids: List[str] = Field(..., alias="outcomeIds", min_length=1)
    model_config = ConfigDict(populate_by_name=True)


class ReferenceReorderRequest(BaseModel):
    reference_ids: List[str] = Field(..., alias="referenceIds", min_length=1)
    model_config = ConfigDict(populate_by_name=True)


class ResourceReorderRequest(BaseModel):
    resource_ids: List[str] = Field(..., alias="resourceIds", min_length=1)
    model_config = ConfigDict(populate_by_name=True)
