from typing import Optional, List, Dict, Any, Union
from datetime import datetime, timezone
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from app.schemas.common import PaginationMeta
from app.models.course_outcome import VALID_BLOOM_LEVELS

VALID_CONTENT_TYPES = {"mcq", "assessment", "activity", "learning_material"}
VALID_STATUSES = {"draft", "generated", "approved"}


class MCQOption(BaseModel):
    id: str = Field(..., description="Option identifier")
    text: str = Field(..., description="Option display text")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("id", mode="before")
    @classmethod
    def validate_option_id(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Option ID cannot be empty.")
            return val
        raise ValueError("Option ID must be a non-empty string.")

    @field_validator("text", mode="before")
    @classmethod
    def validate_option_text(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Option text cannot be empty.")
            return val
        raise ValueError("Option text must be a non-empty string.")


class MCQData(BaseModel):
    """
    Structured MCQ representation stored within contents.content_data JSONB.
    """
    question: str = Field(..., description="Question stem text")
    options: List[MCQOption] = Field(..., min_length=2, description="At least 2 choices")
    correct_option_id: str = Field(
        ...,
        alias="correctOptionId",
        description="ID of the single correct option matching one option in options",
    )
    explanation: Optional[str] = Field("", description="Pedagogical explanation of the answer")
    marks: Union[int, float] = Field(..., gt=0, description="Marks allotted, must be > 0")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("question", mode="before")
    @classmethod
    def validate_question(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Question cannot be empty.")
            return val
        raise ValueError("Question must be a non-empty string.")

    @field_validator("correct_option_id", mode="before")
    @classmethod
    def validate_correct_option_id(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("correctOptionId cannot be empty.")
            return val
        raise ValueError("correctOptionId must be a non-empty string.")

    @field_validator("explanation", mode="before")
    @classmethod
    def validate_explanation(cls, v: Any) -> str:
        if v is None:
            return ""
        if isinstance(v, str):
            return v.strip()
        return str(v)

    @field_validator("marks", mode="before")
    @classmethod
    def validate_marks(cls, v: Any) -> Union[int, float]:
        if v is None:
            raise ValueError("marks is required and must be greater than 0.")
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("marks must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("marks must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @model_validator(mode="after")
    def validate_mcq_structure(self) -> "MCQData":
        # 1. At least 2 options
        if not self.options or len(self.options) < 2:
            raise ValueError("MCQ must contain at least 2 options.")

        # 2. Option IDs must be unique
        option_ids = [opt.id for opt in self.options]
        if len(option_ids) != len(set(option_ids)):
            raise ValueError("Option IDs must be unique.")

        # 3. Exactly one correctOptionId and it must match an option ID
        if not self.correct_option_id:
            raise ValueError("Exactly one correctOptionId is required.")

        matching_ids = [opt_id for opt_id in option_ids if opt_id == self.correct_option_id]
        if len(matching_ids) != 1:
            raise ValueError(
                f"correctOptionId '{self.correct_option_id}' does not match any valid option ID. Available IDs: {', '.join(option_ids)}."
            )

        return self


def validate_mcq_payload(content_data: Any) -> Dict[str, Any]:
    """
    Validates content_data JSONB against the MCQ structure and constraints.
    Supports either direct MCQData payload ({question, options, correctOptionId, explanation, marks})
    or container payload containing a single MCQ or list of MCQs ({question: ..., ...} or {questions: [...]}).
    Returns normalized dictionary representation.
    """
    if not isinstance(content_data, dict):
        raise ValueError("MCQ content_data must be a valid JSON object.")

    # If payload is a direct single MCQ
    if "question" in content_data or "options" in content_data:
        validated = MCQData.model_validate(content_data)
        return validated.model_dump(by_alias=True)

    # If payload is wrapped under "questions": [...]
    if "questions" in content_data and isinstance(content_data["questions"], list):
        if not content_data["questions"]:
            raise ValueError("MCQ questions list cannot be empty.")
        validated_questions = []
        for q in content_data["questions"]:
            if not isinstance(q, dict):
                raise ValueError("Each MCQ item must be an object.")
            # If options are given as strings, normalize or validate
            v_item = MCQData.model_validate(q)
            validated_questions.append(v_item.model_dump(by_alias=True))
        data_copy = dict(content_data)
        data_copy["questions"] = validated_questions
        return data_copy

    raise ValueError("MCQ content_data must contain 'question', 'options', 'correctOptionId', 'explanation', and 'marks'.")


# =====================================================================
# Assessment Structured Content Schema & Validators
# =====================================================================

VALID_ASSESSMENT_QUESTION_TYPES = {"mcq", "short_answer", "long_answer"}


class AssessmentQuestion(BaseModel):
    id: str = Field(..., alias="questionId", description="Unique question identifier")
    question: str = Field(..., description="Question stem text")
    marks: Union[int, float] = Field(..., gt=0, description="Marks allotted, must be > 0")
    question_type: str = Field(
        ...,
        alias="questionType",
        description="Question type: mcq, short_answer, long_answer",
    )
    options: Optional[List[Any]] = None
    correct_option_id: Optional[str] = Field(None, alias="correctOptionId")
    correct_answer: Optional[str] = Field(None, alias="correctAnswer")
    explanation: Optional[str] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    difficulty: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True, from_attributes=True, extra="ignore")

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Question ID cannot be empty.")
            return val
        raise ValueError("Question ID must be a non-empty string.")

    @field_validator("question", mode="before")
    @classmethod
    def validate_question(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Question text cannot be empty.")
            return val
        raise ValueError("Question text must be a non-empty string.")

    @field_validator("marks", mode="before")
    @classmethod
    def validate_marks(cls, v: Any) -> Union[int, float]:
        if v is None:
            raise ValueError("marks is required and must be greater than 0.")
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("marks must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("marks must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @field_validator("question_type", mode="before")
    @classmethod
    def validate_question_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_").replace(" ", "_")
            if val in VALID_ASSESSMENT_QUESTION_TYPES:
                return val
            raise ValueError(
                f"Invalid questionType: '{v}'. Must be one of: {', '.join(sorted(VALID_ASSESSMENT_QUESTION_TYPES))}."
            )
        raise ValueError("questionType must be a non-empty string.")

    @model_validator(mode="after")
    def validate_mcq_options_and_correct_id(self) -> "AssessmentQuestion":
        if self.question_type == "mcq" and self.options is not None:
            if not isinstance(self.options, list):
                raise ValueError("options must be a list.")
            if len(self.options) < 2:
                raise ValueError("MCQ questions with options must contain at least 2 options.")
            opt_ids = []
            for opt in self.options:
                if not isinstance(opt, dict) or not opt.get("id"):
                    raise ValueError("Each option must have a non-empty id.")
                oid = str(opt.get("id")).strip()
                opt_ids.append(oid)
            if len(opt_ids) != len(set(opt_ids)):
                raise ValueError("MCQ options must have unique option IDs.")
            
            c_id = self.correct_option_id or self.correct_answer
            if c_id is not None:
                clean_cid = str(c_id).strip()
                if clean_cid not in opt_ids:
                    raise ValueError(f"correctOptionId '{clean_cid}' does not match any option ID. Available IDs: {', '.join(opt_ids)}")
                self.correct_option_id = clean_cid
        return self


class AssessmentData(BaseModel):
    title: str = Field(..., description="Assessment title")
    description: Optional[str] = Field("", description="Assessment overview or syllabus scope")
    instructions: Optional[str] = Field("", description="Student instructions for examination")
    questions: List[AssessmentQuestion] = Field(..., min_length=1, description="List of assessment questions")
    answers: Optional[List[Any]] = Field(None, description="Optional canonical answer list for synchronization")
    total_marks: Union[int, float] = Field(..., alias="totalMarks", gt=0, description="Total examination marks, must be > 0")
    duration_minutes: Union[int, float] = Field(..., alias="durationMinutes", gt=0, description="Examination duration in minutes, must be > 0")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Assessment title cannot be empty.")
            return val
        raise ValueError("Assessment title must be a non-empty string.")

    @field_validator("description", "instructions", mode="before")
    @classmethod
    def validate_optional_text(cls, v: Any) -> str:
        if v is None:
            return ""
        if isinstance(v, str):
            return v.strip()
        return str(v)

    @field_validator("total_marks", mode="before")
    @classmethod
    def validate_total_marks(cls, v: Any) -> Union[int, float]:
        if v is None:
            raise ValueError("totalMarks is required and must be greater than 0.")
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("totalMarks must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("totalMarks must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @field_validator("duration_minutes", mode="before")
    @classmethod
    def validate_duration_minutes(cls, v: Any) -> Union[int, float]:
        if v is None:
            raise ValueError("durationMinutes is required and must be greater than 0.")
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("durationMinutes must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("durationMinutes must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @model_validator(mode="after")
    def validate_assessment_structure(self) -> "AssessmentData":
        if not self.questions or len(self.questions) < 1:
            raise ValueError("Assessment must contain at least 1 question.")

        question_ids = [q.id for q in self.questions]
        if len(question_ids) != len(set(question_ids)):
            raise ValueError("Question IDs must be unique.")

        if self.answers is not None:
            if not isinstance(self.answers, list):
                raise ValueError("answers must be a list of answer objects.")
            for ans in self.answers:
                if not isinstance(ans, dict):
                    raise ValueError("Each answer must be an object.")
                ans_qid = ans.get("questionId") or ans.get("id")
                if not ans_qid or str(ans_qid).strip() not in question_ids:
                    raise ValueError(f"Orphan answer detected: references non-existent questionId '{ans_qid}'.")

        return self


def validate_assessment_payload(content_data: Any) -> Dict[str, Any]:
    """
    Validates content_data JSONB against the Assessment structure and constraints.
    Returns normalized dictionary representation.
    """
    if not isinstance(content_data, dict):
        raise ValueError("Assessment content_data must be a valid JSON object.")

    if not content_data or ("title" not in content_data and "questions" not in content_data):
        raise ValueError("Assessment content_data must contain 'title', 'questions', 'totalMarks', and 'durationMinutes'.")

    validated = AssessmentData.model_validate(content_data)
    return validated.model_dump(by_alias=True)


# =====================================================================
# Activity Structured Content Schema & Validators
# =====================================================================

class ActivityData(BaseModel):
    title: str = Field(..., description="Activity title")
    description: Optional[str] = Field("", description="Activity overview or pedagogical context")
    instructions: Optional[str] = Field("", description="Student instructions for the activity")
    activity_type: str = Field(..., alias="activityType", description="Activity format or type")
    estimated_minutes: Union[int, float] = Field(..., alias="estimatedMinutes", gt=0, description="Estimated activity time, must be > 0")
    objectives: Optional[List[str]] = Field(default_factory=list, description="Learning objectives")
    steps: List[str] = Field(..., min_length=1, description="Sequential steps for activity")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Activity title cannot be empty.")
            return val
        raise ValueError("Activity title must be a non-empty string.")

    @field_validator("description", "instructions", mode="before")
    @classmethod
    def validate_optional_text(cls, v: Any) -> str:
        if v is None:
            return ""
        if isinstance(v, str):
            return v.strip()
        return str(v)

    @field_validator("activity_type", mode="before")
    @classmethod
    def validate_activity_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("activityType cannot be empty.")
            return val
        raise ValueError("activityType must be a non-empty string.")

    @field_validator("estimated_minutes", mode="before")
    @classmethod
    def validate_estimated_minutes(cls, v: Any) -> Union[int, float]:
        if v is None:
            raise ValueError("estimatedMinutes is required and must be greater than 0.")
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("estimatedMinutes must be a numeric value greater than 0.")
        if num <= 0:
            raise ValueError("estimatedMinutes must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num

    @field_validator("objectives", mode="before")
    @classmethod
    def validate_objectives(cls, v: Any) -> List[str]:
        if v is None:
            return []
        if not isinstance(v, list):
            raise ValueError("objectives must be a list of non-empty strings when provided.")
        cleaned = []
        for item in v:
            if not isinstance(item, str) or not item.strip():
                raise ValueError("Each objective must be a non-empty string.")
            cleaned.append(item.strip())
        return cleaned

    @field_validator("steps", mode="before")
    @classmethod
    def validate_steps(cls, v: Any) -> List[str]:
        if not isinstance(v, list) or len(v) == 0:
            raise ValueError("Activity steps must contain at least 1 step.")
        cleaned_steps = []
        for step in v:
            if isinstance(step, str):
                s = step.strip()
                if not s:
                    raise ValueError("Each step must contain non-empty text.")
                cleaned_steps.append(s)
            elif isinstance(step, dict):
                val = step.get("text") or step.get("step") or step.get("instruction")
                if not val or not isinstance(val, str) or not val.strip():
                    raise ValueError("Each step must contain non-empty text.")
                cleaned_steps.append(val.strip())
            else:
                raise ValueError("Each step must contain non-empty text.")
        return cleaned_steps

    @model_validator(mode="after")
    def validate_activity_structure(self) -> "ActivityData":
        if not self.steps or len(self.steps) < 1:
            raise ValueError("Activity steps must contain at least 1 step.")
        return self


def validate_activity_payload(content_data: Any) -> Dict[str, Any]:
    """
    Validates content_data JSONB against the Activity structure and constraints.
    Returns normalized dictionary representation.
    """
    if not isinstance(content_data, dict):
        raise ValueError("Activity content_data must be a valid JSON object.")

    if not content_data or ("title" not in content_data and "activityType" not in content_data and "steps" not in content_data):
        raise ValueError("Activity content_data must contain 'title', 'activityType', 'estimatedMinutes', and 'steps'.")

    validated = ActivityData.model_validate(content_data)
    return validated.model_dump(by_alias=True)


# =====================================================================
# Learning Material Structured Content Schema & Validators
# =====================================================================

class LearningMaterialData(BaseModel):
    title: str = Field(..., description="Learning material title")
    description: Optional[str] = Field("", description="Optional overview or summary")
    material_type: str = Field(..., alias="materialType", description="Material format or type (e.g. lecture_notes, summary, guide, textbook_chapter)")
    content: str = Field(..., description="Main body or content text of the material")
    learning_objectives: Optional[List[str]] = Field(default_factory=list, alias="learningObjectives", description="Key learning outcomes or objectives")
    estimated_minutes: Optional[Union[int, float]] = Field(None, alias="estimatedMinutes", description="Estimated study or reading time in minutes")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Learning material title cannot be empty.")
            return val
        raise ValueError("Learning material title must be a non-empty string.")

    @field_validator("material_type", mode="before")
    @classmethod
    def validate_material_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("materialType cannot be empty.")
            return val
        raise ValueError("materialType must be a non-empty string.")

    @field_validator("content", mode="before")
    @classmethod
    def validate_content(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Learning material content cannot be empty.")
            return val
        raise ValueError("Learning material content must be a non-empty string.")

    @field_validator("description", mode="before")
    @classmethod
    def validate_description(cls, v: Any) -> str:
        if v is None:
            return ""
        if isinstance(v, str):
            return v.strip()
        return str(v)

    @field_validator("learning_objectives", mode="before")
    @classmethod
    def validate_learning_objectives(cls, v: Any) -> List[str]:
        if v is None:
            return []
        if not isinstance(v, list):
            raise ValueError("learningObjectives must be a list of non-empty strings when provided.")
        cleaned = []
        for item in v:
            if not isinstance(item, str) or not item.strip():
                raise ValueError("Each learning objective must be a non-empty string.")
            cleaned.append(item.strip())
        return cleaned

    @field_validator("estimated_minutes", mode="before")
    @classmethod
    def validate_estimated_minutes(cls, v: Any) -> Optional[Union[int, float]]:
        if v is None:
            return None
        try:
            num = float(v)
        except (ValueError, TypeError):
            raise ValueError("estimatedMinutes must be a positive number when provided.")
        if num <= 0:
            raise ValueError("estimatedMinutes must be greater than 0.")
        if num.is_integer():
            return int(num)
        return num


def validate_learning_material_payload(content_data: Any) -> Dict[str, Any]:
    """
    Validates content_data JSONB against the Learning Material structure and constraints.
    Returns normalized dictionary representation.
    """
    if not isinstance(content_data, dict):
        raise ValueError("Learning Material content_data must be a valid JSON object.")

    if not content_data or ("title" not in content_data and "materialType" not in content_data and "content" not in content_data):
        raise ValueError("Learning Material content_data must contain 'title', 'materialType', and 'content'.")

    validated = LearningMaterialData.model_validate(content_data)
    return validated.model_dump(by_alias=True)



class ContentBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255, description="Title of academic content")
    content_type: str = Field(
        ...,
        alias="contentType",
        description="Content type: mcq, assessment, activity, learning_material",
    )
    status: Optional[str] = Field("draft", description="Lifecycle status: draft, generated, approved")
    description: Optional[str] = Field(None, description="Optional content description or notes")
    difficulty: Optional[str] = Field(None, description="Pedagogical difficulty: easy, medium, hard, mixed")
    bloom_level: Optional[str] = Field(None, alias="bloomLevel", description="Bloom taxonomy level")
    language: Optional[str] = Field("English", description="Academic language: English, Tamil")
    question_count: Optional[int] = Field(None, alias="questionCount", description="Number of questions if applicable")
    generation_config: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        alias="generationConfig",
        description="Generation configuration parameters (JSONB)",
    )
    content_data: Optional[Dict[str, Any]] = Field(
        default=None,
        alias="content",
        description="Generated academic content payload (JSONB)",
    )
    version_number: Optional[int] = Field(1, alias="versionNumber", description="Content version number")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @field_validator("content_type", mode="before")
    @classmethod
    def normalize_content_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_")
            if val in VALID_CONTENT_TYPES:
                return val
            raise ValueError(f"Invalid content type: {v}. Must be one of: {', '.join(sorted(VALID_CONTENT_TYPES))}.")
        raise ValueError("Content type must be a string.")

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status(cls, v: Any) -> str:
        if v is None:
            return "draft"
        if isinstance(v, str):
            val = v.strip().lower()
            if val in VALID_STATUSES:
                return val
            raise ValueError(f"Invalid status: {v}. Must be one of: {', '.join(sorted(VALID_STATUSES))}.")
        return "draft"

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

    @model_validator(mode="after")
    def validate_content_payload(self) -> "ContentBase":
        if self.content_data is not None:
            if self.content_type == "mcq":
                self.content_data = validate_mcq_payload(self.content_data)
            elif self.content_type == "assessment":
                self.content_data = validate_assessment_payload(self.content_data)
            elif self.content_type == "activity":
                self.content_data = validate_activity_payload(self.content_data)
            elif self.content_type == "learning_material":
                self.content_data = validate_learning_material_payload(self.content_data)
        return self


class ContentCreate(ContentBase):
    course_id: str = Field(..., alias="courseId", description="Course UUID this content belongs to")


class ContentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    content_type: Optional[str] = Field(None, alias="contentType")
    status: Optional[str] = None
    description: Optional[str] = None
    difficulty: Optional[str] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    language: Optional[str] = None
    course_id: Optional[str] = Field(None, alias="courseId")
    question_count: Optional[int] = Field(None, alias="questionCount")
    generation_config: Optional[Dict[str, Any]] = Field(None, alias="generationConfig")
    content_data: Optional[Dict[str, Any]] = Field(None, alias="content")
    version_number: Optional[int] = Field(None, alias="versionNumber")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @field_validator("content_type", mode="before")
    @classmethod
    def validate_update_content_type(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_")
            if val in VALID_CONTENT_TYPES:
                return val
            raise ValueError(f"Invalid content type: {v}. Must be one of: {', '.join(sorted(VALID_CONTENT_TYPES))}.")
        return None

    @field_validator("status", mode="before")
    @classmethod
    def validate_update_status(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        if isinstance(v, str):
            val = v.strip().lower()
            if val in VALID_STATUSES:
                return val
            raise ValueError(f"Invalid status: {v}. Must be one of: {', '.join(sorted(VALID_STATUSES))}.")
        return None

    @field_validator("bloom_level", mode="before")
    @classmethod
    def validate_update_bloom_level(cls, v: Any) -> Optional[str]:
        if v is not None and isinstance(v, str) and v.strip():
            matched = next((level for level in VALID_BLOOM_LEVELS if level.lower() == v.strip().lower()), None)
            if not matched:
                raise ValueError(
                    f"Invalid Bloom's taxonomy level '{v}'. Valid levels are: {', '.join(VALID_BLOOM_LEVELS)}"
                )
            return matched
        return None

    @model_validator(mode="after")
    def validate_update_payload(self) -> "ContentUpdate":
        if self.content_data is not None and self.content_type is not None:
            if self.content_type == "mcq":
                self.content_data = validate_mcq_payload(self.content_data)
            elif self.content_type == "assessment":
                self.content_data = validate_assessment_payload(self.content_data)
            elif self.content_type == "activity":
                self.content_data = validate_activity_payload(self.content_data)
            elif self.content_type == "learning_material":
                self.content_data = validate_learning_material_payload(self.content_data)
        return self


class ContentListItem(BaseModel):
    """
    Lightweight item representation for Content Library list views.
    """
    id: str
    faculty_id: str = Field(..., alias="facultyId")
    course_id: str = Field(..., alias="courseId")
    title: str
    content_type: str = Field(..., alias="contentType")
    status: str
    description: Optional[str] = None
    difficulty: Optional[str] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    language: str
    question_count: Optional[int] = Field(None, alias="questionCount")
    version_number: int = Field(1, alias="versionNumber")
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class ContentResponse(BaseModel):
    """
    Complete Content response schema matching B7-A Content model.
    """
    id: str
    faculty_id: str = Field(..., alias="facultyId")
    course_id: str = Field(..., alias="courseId")
    title: str
    content_type: str = Field(..., alias="contentType")
    status: str
    description: Optional[str] = None
    difficulty: Optional[str] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    language: str
    question_count: Optional[int] = Field(None, alias="questionCount")
    generation_config: Dict[str, Any] = Field(default_factory=dict, alias="generationConfig")
    content_data: Dict[str, Any] = Field(default_factory=dict, alias="content")
    version_number: int = Field(1, alias="versionNumber")
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_content(cls, content) -> "ContentResponse":
        return cls(
            id=str(content.id),
            facultyId=str(content.faculty_id),
            courseId=str(content.course_id),
            title=content.title,
            contentType=content.content_type,
            status=content.status,
            description=content.description,
            difficulty=content.difficulty,
            bloomLevel=content.bloom_level,
            language=content.language,
            questionCount=content.question_count,
            generationConfig=content.generation_config or {},
            content=content.content_data or {},
            versionNumber=content.version_number or 1,
            createdAt=content.created_at.isoformat() if content.created_at else datetime.now(timezone.utc).isoformat(),
            updatedAt=content.updated_at.isoformat() if content.updated_at else datetime.now(timezone.utc).isoformat(),
        )


class ContentListResponse(BaseModel):
    items: List[ContentListItem]
    total: int
    page: int = 1
    page_size: int = Field(20, alias="pageSize")
    total_pages: int = Field(0, alias="totalPages")
    pagination: Optional[PaginationMeta] = None

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class DuplicateCheckRequest(BaseModel):
    course_id: str = Field(..., alias="courseId", description="Course UUID")
    content_id: Optional[str] = Field(None, alias="contentId", description="Optional Content UUID to exclude self during update checks")
    content_type: str = Field(..., alias="contentType", description="Content type to check within")
    title: str = Field(..., min_length=1, max_length=255, description="Proposed content title")
    content_data: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        alias="content",
        description="Proposed content payload",
    )

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @field_validator("content_type", mode="before")
    @classmethod
    def normalize_content_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_")
            if val in VALID_CONTENT_TYPES:
                return val
            raise ValueError(f"Invalid content type: {v}. Must be one of: {', '.join(sorted(VALID_CONTENT_TYPES))}.")
        raise ValueError("Content type must be a string.")


class DuplicateCheckResponse(BaseModel):
    is_duplicate: bool = Field(..., alias="isDuplicate")
    similarity_score: float = Field(..., alias="similarityScore")
    matched_content_id: Optional[str] = Field(None, alias="matchedContentId")
    matched_title: Optional[str] = Field(None, alias="matchedTitle")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class ContentVersionResponse(BaseModel):
    id: str
    content_id: str = Field(..., alias="contentId")
    created_by: str = Field(..., alias="createdBy")
    version_number: int = Field(..., alias="versionNumber")
    title: str
    status: str
    description: Optional[str] = None
    difficulty: Optional[str] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    language: str
    question_count: Optional[int] = Field(None, alias="questionCount")
    generation_config: Dict[str, Any] = Field(default_factory=dict, alias="generationConfig")
    content_data: Dict[str, Any] = Field(default_factory=dict, alias="content")
    created_at: str = Field(..., alias="createdAt")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_version(cls, version) -> "ContentVersionResponse":
        return cls(
            id=str(version.id),
            contentId=str(version.content_id),
            createdBy=str(version.created_by),
            versionNumber=version.version_number,
            title=version.title,
            status=version.status,
            description=version.description,
            difficulty=version.difficulty,
            bloomLevel=version.bloom_level,
            language=version.language,
            questionCount=version.question_count,
            generationConfig=version.generation_config or {},
            content=version.content_data or {},
            createdAt=version.created_at.isoformat() if version.created_at else datetime.now(timezone.utc).isoformat(),
        )


class ContentVersionListResponse(BaseModel):
    items: List[ContentVersionResponse]
    total: int
    content_id: str = Field(..., alias="contentId")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


