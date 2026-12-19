from typing import Optional, List, Dict, Any, Union
import uuid
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from app.schemas.content import VALID_CONTENT_TYPES
from app.models.course_outcome import VALID_BLOOM_LEVELS
from app.schemas.rag import GroundingMetadata

VALID_GENERATION_STATUSES = {"queued", "processing", "completed", "failed"}
VALID_DIFFICULTIES = {"easy", "medium", "hard", "beginner", "intermediate", "advanced", "mixed"}


class AIGenerationRequest(BaseModel):
    course_id: str = Field(..., alias="courseId", description="Course UUID")
    content_type: str = Field(
        ...,
        alias="contentType",
        description="Content type to generate: mcq, assessment, activity, learning_material",
    )
    generation_prompt: str = Field(
        ...,
        alias="generationPrompt",
        description="Pedagogical instructions and topic for content generation",
    )
    question_count: Optional[int] = Field(
        None,
        alias="questionCount",
        description="Number of questions to generate (when applicable)",
    )
    difficulty: Optional[str] = Field(
        None,
        description="Target difficulty level (easy, medium, hard, beginner, intermediate, advanced)",
    )
    bloom_level: Optional[str] = Field(
        None,
        alias="bloomLevel",
        description="Target Bloom's taxonomy level (Remember, Understand, Apply, Analyze, Evaluate, Create)",
    )
    language: Optional[str] = Field(
        "English",
        description="Language for generation (e.g. English, Tamil)",
    )
    marks: Optional[Union[int, float]] = Field(
        None,
        description="Marks per question or total marks (when applicable)",
    )
    duration_minutes: Optional[Union[int, float]] = Field(
        None,
        alias="durationMinutes",
        description="Estimated duration in minutes (when applicable)",
    )
    source_document_ids: Optional[List[str]] = Field(
        default_factory=list,
        alias="sourceDocumentIds",
        description="List of source document UUIDs for reference",
    )
    additional_instructions: Optional[str] = Field(
        None,
        alias="additionalInstructions",
        description="Optional formatting, style, or rubric guidelines",
    )
    use_rag: bool = Field(
        default=False,
        alias="useRag",
        description="Whether to perform retrieval-augmented generation (RAG) using course source documents",
    )
    retrieval_top_k: int = Field(
        default=5,
        alias="retrievalTopK",
        ge=1,
        le=50,
        description="Maximum number of relevant chunks to retrieve for RAG grounding (1-50)",
    )
    retrieval_similarity_threshold: Optional[float] = Field(
        default=None,
        alias="retrievalSimilarityThreshold",
        ge=0.0,
        le=1.0,
        description="Optional minimum cosine similarity threshold for retrieved chunks [0.0, 1.0]",
    )

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @field_validator("course_id", mode="before")
    @classmethod
    def validate_course_id(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            try:
                uuid.UUID(val)
                return val
            except ValueError:
                raise ValueError("courseId must be a valid UUID format.")
        raise ValueError("courseId must be a string UUID.")

    @field_validator("content_type", mode="before")
    @classmethod
    def validate_content_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_")
            if val in VALID_CONTENT_TYPES:
                return val
            raise ValueError(f"Invalid contentType: '{v}'. Must be one of: {', '.join(sorted(VALID_CONTENT_TYPES))}.")
        raise ValueError("contentType must be a string.")

    @field_validator("generation_prompt", mode="before")
    @classmethod
    def validate_generation_prompt(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("generationPrompt cannot be empty or whitespace only.")
            return val
        raise ValueError("generationPrompt must be a non-empty string.")

    @field_validator("question_count", mode="before")
    @classmethod
    def validate_question_count(cls, v: Any) -> Optional[int]:
        if v is None:
            return None
        try:
            num = int(v)
        except (ValueError, TypeError):
            raise ValueError("questionCount must be an integer greater than 0.")
        if num <= 0:
            raise ValueError("questionCount must be greater than 0.")
        return num

    @field_validator("marks", mode="before")
    @classmethod
    def validate_marks(cls, v: Any) -> Optional[Union[int, float]]:
        if v is None:
            return None
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("marks must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("marks must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @field_validator("duration_minutes", mode="before")
    @classmethod
    def validate_duration_minutes(cls, v: Any) -> Optional[Union[int, float]]:
        if v is None:
            return None
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("durationMinutes must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("durationMinutes must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @field_validator("source_document_ids", mode="before")
    @classmethod
    def validate_source_document_ids(cls, v: Any) -> List[str]:
        if v is None:
            return []
        if not isinstance(v, list):
            raise ValueError("sourceDocumentIds must be a list of UUID strings.")
        cleaned = []
        for doc_id in v:
            if not isinstance(doc_id, str) or not doc_id.strip():
                raise ValueError("Each sourceDocumentId must be a non-empty UUID string.")
            try:
                uuid.UUID(doc_id.strip())
                cleaned.append(doc_id.strip())
            except ValueError:
                raise ValueError(f"Invalid UUID format in sourceDocumentIds: '{doc_id}'.")
        return cleaned

    @field_validator("language", mode="before")
    @classmethod
    def validate_language(cls, v: Any) -> str:
        if v is None:
            return "English"
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("language cannot be empty string when provided.")
            return val
        raise ValueError("language must be a string.")

    @field_validator("difficulty", mode="before")
    @classmethod
    def validate_difficulty(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        if isinstance(v, str):
            val = v.strip().lower()
            if val in VALID_DIFFICULTIES:
                return val
            return val
        return None

    @field_validator("bloom_level", mode="before")
    @classmethod
    def validate_bloom_level(cls, v: Any) -> Optional[str]:
        if v is not None and isinstance(v, str) and v.strip():
            matched = next((level for level in VALID_BLOOM_LEVELS if level.lower() == v.strip().lower()), None)
            if not matched:
                raise ValueError(
                    f"Invalid Bloom's taxonomy level '{v}'. Valid levels are: {', '.join(VALID_BLOOM_LEVELS)}"
                )
            return matched
        return None


class AIGenerationUsage(BaseModel):
    prompt_tokens: int = Field(0, alias="promptTokens")
    completion_tokens: int = Field(0, alias="completionTokens")
    total_tokens: int = Field(0, alias="totalTokens")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)


class AIGenerationResponse(BaseModel):
    generation_id: str = Field(..., alias="generationId", description="Unique generation run UUID")
    status: str = Field("completed", description="Status: queued, processing, completed, failed")
    content_type: str = Field(..., alias="contentType", description="Generated content type")
    content: Dict[str, Any] = Field(..., description="Structured content payload matching B8/B9 schemas")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Generation metadata and parameters")
    warnings: List[str] = Field(default_factory=list, description="Non-fatal warnings during generation")
    provider: str = Field("mock", description="AI provider identification (e.g. mock, gemini)")
    model: str = Field("mock-academic-model-v1", description="Model identifier")
    usage: Optional[AIGenerationUsage] = Field(None, description="Token or generation resource usage")
    content_id: Optional[str] = Field(None, alias="contentId", description="Persisted Content UUID in database")
    duplicate_detected: bool = Field(False, alias="duplicateDetected", description="Whether duplicate content was detected")
    duplicate_content_id: Optional[str] = Field(None, alias="duplicateContentId", description="Matched duplicate content UUID")
    idempotent_replay: bool = Field(False, alias="idempotentReplay", description="Whether response was replayed via idempotency key")
    grounding: Optional[GroundingMetadata] = Field(default=None, description="Retrieval-augmented grounding provenance metadata")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )
