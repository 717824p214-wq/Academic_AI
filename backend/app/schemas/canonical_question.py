"""
Canonical Question and Answer Key Schemas, Models, and Synchronization Rules.
Implements B9-A (Canonical Question & Answer Foundation) and B9-B (Question Paper ↔ Answer Key Synchronization).
"""

from typing import List, Dict, Any, Optional, Union
import uuid
from pydantic import (
    BaseModel,
    Field,
    field_validator,
    model_validator,
    ConfigDict,
)

VALID_CANONICAL_QUESTION_TYPES = {"mcq", "short_answer", "long_answer"}


# =====================================================================
# Canonical Option Model (for MCQ)
# =====================================================================

class CanonicalOption(BaseModel):
    id: str = Field(..., description="Unique option identifier within the question (e.g. 'A', '1', uuid)")
    text: str = Field(..., description="Option display text")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, v: Any) -> str:
        if isinstance(v, (int, float)):
            v = str(v)
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Option ID cannot be empty.")
            return val
        raise ValueError("Option ID must be a non-empty string.")

    @field_validator("text", mode="before")
    @classmethod
    def validate_text(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Option text cannot be empty.")
            return val
        raise ValueError("Option text must be a non-empty string.")


# =====================================================================
# Canonical Question Model
# =====================================================================

class CanonicalQuestion(BaseModel):
    question_id: str = Field(
        ...,
        alias="questionId",
        description="Stable unique identifier for the question across paper and answer key",
    )
    question: str = Field(..., description="Question prompt / stem text")
    question_type: str = Field(
        ...,
        alias="questionType",
        description="Question type: mcq, short_answer, long_answer",
    )
    marks: Union[int, float] = Field(..., gt=0, description="Marks allotted, must be > 0")
    options: Optional[List[CanonicalOption]] = Field(
        None,
        description="List of choices for MCQ questions (at least 2 with unique IDs)",
    )
    correct_option_id: Optional[str] = Field(
        None,
        alias="correctOptionId",
        description="Identifier of the correct option for MCQ questions",
    )
    correct_answer: Optional[str] = Field(
        None,
        alias="correctAnswer",
        description="Expected answer for short_answer, or reference model answer for long_answer",
    )
    explanation: Optional[str] = Field(
        None,
        description="Pedagogical explanation or solution rationale",
    )
    bloom_level: Optional[str] = Field(
        None,
        alias="bloomLevel",
        description="Bloom's taxonomy cognitive level",
    )
    difficulty: Optional[str] = Field(
        None,
        description="Question difficulty rating",
    )

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
        extra="ignore",
    )

    @field_validator("question_id", mode="before")
    @classmethod
    def validate_question_id(cls, v: Any) -> str:
        if isinstance(v, (int, float)):
            v = str(v)
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("questionId cannot be empty.")
            return val
        raise ValueError("questionId must be a non-empty string.")

    @field_validator("question", mode="before")
    @classmethod
    def validate_question_text(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Question text cannot be empty.")
            return val
        raise ValueError("Question text must be a non-empty string.")

    @field_validator("question_type", mode="before")
    @classmethod
    def validate_question_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_").replace(" ", "_")
            if val in VALID_CANONICAL_QUESTION_TYPES:
                return val
            raise ValueError(
                f"Invalid questionType: '{v}'. Must be one of: {', '.join(sorted(VALID_CANONICAL_QUESTION_TYPES))}."
            )
        raise ValueError("questionType must be a non-empty string.")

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

    @field_validator("options", mode="before")
    @classmethod
    def validate_options_list(cls, v: Any) -> Optional[List[Any]]:
        if v is None:
            return None
        if not isinstance(v, list):
            raise ValueError("options must be a list of option objects.")
        return v

    @model_validator(mode="after")
    def validate_question_consistency(self) -> "CanonicalQuestion":
        if self.question_type == "mcq":
            if not self.options or len(self.options) < 2:
                raise ValueError("MCQ questions must contain at least 2 options.")
            
            option_ids = [opt.id for opt in self.options]
            if len(option_ids) != len(set(option_ids)):
                raise ValueError("MCQ options must have unique option IDs.")

            # If correctOptionId is specified, it must reference an existing option
            effective_correct_id = self.correct_option_id or self.correct_answer
            if effective_correct_id:
                clean_id = effective_correct_id.strip()
                if clean_id not in option_ids:
                    raise ValueError(
                        f"correctOptionId '{clean_id}' does not match any option ID. Available IDs: {', '.join(option_ids)}"
                    )
                self.correct_option_id = clean_id
            else:
                # Require correctOptionId for canonical MCQ
                raise ValueError("MCQ questions require a valid 'correctOptionId' referencing one of the options.")

        return self


# =====================================================================
# Canonical Answer Model
# =====================================================================

class CanonicalAnswer(BaseModel):
    question_id: str = Field(
        ...,
        alias="questionId",
        description="Stable question identifier corresponding to the canonical question",
    )
    answer: str = Field(..., description="Canonical answer (correct option ID, expected answer, or reference answer)")
    answer_type: Optional[str] = Field(
        None,
        alias="answerType",
        description="Type of answer: mcq, short_answer, long_answer",
    )
    marks: Union[int, float] = Field(..., gt=0, description="Marks allotted, must be > 0")
    explanation: Optional[str] = Field(
        None,
        description="Pedagogical explanation or solution rationale",
    )

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
        extra="ignore",
    )

    @field_validator("question_id", mode="before")
    @classmethod
    def validate_question_id(cls, v: Any) -> str:
        if isinstance(v, (int, float)):
            v = str(v)
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("questionId cannot be empty.")
            return val
        raise ValueError("questionId must be a non-empty string.")

    @field_validator("answer", mode="before")
    @classmethod
    def validate_answer(cls, v: Any) -> str:
        if isinstance(v, (int, float)):
            v = str(v)
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Answer text cannot be empty.")
            return val
        raise ValueError("Answer text must be a non-empty string.")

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


# =====================================================================
# Question Paper Output Representation (No Answers Permitted)
# =====================================================================

class QuestionPaperOption(BaseModel):
    id: str
    text: str

    model_config = ConfigDict(populate_by_name=True)


class QuestionPaperItem(BaseModel):
    question_id: str = Field(..., alias="questionId")
    order: int = Field(..., description="1-based sequence order in question paper")
    question: str
    question_type: str = Field(..., alias="questionType")
    marks: Union[int, float]
    options: Optional[List[QuestionPaperOption]] = None
    bloom_level: Optional[str] = Field(None, alias="bloomLevel")
    difficulty: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

    @model_validator(mode="after")
    def ensure_no_answer_leakage(self) -> "QuestionPaperItem":
        # Verification that no answer-revealing fields exist on the model
        prohibited = ["correctOptionId", "correct_option_id", "correctAnswer", "correct_answer", "answer", "explanation"]
        for p in prohibited:
            if hasattr(self, p) and getattr(self, p) is not None:
                raise ValueError(f"CRITICAL LEAKAGE: QuestionPaperItem cannot contain '{p}'")
        return self


class QuestionPaperResponse(BaseModel):
    content_id: str = Field(..., alias="contentId")
    title: str
    total_marks: Union[int, float] = Field(..., alias="totalMarks")
    duration_minutes: Optional[Union[int, float]] = Field(None, alias="durationMinutes")
    question_count: int = Field(..., alias="questionCount")
    questions: List[QuestionPaperItem]

    model_config = ConfigDict(populate_by_name=True)


# =====================================================================
# Answer Key Output Representation (Derived from Same Canonical Data)
# =====================================================================

class AnswerKeyItem(BaseModel):
    question_id: str = Field(..., alias="questionId")
    question_number: int = Field(..., alias="questionNumber", description="1-based sequence order matching Question Paper")
    question_type: str = Field(..., alias="questionType")
    answer: str = Field(..., description="Canonical answer representation")
    correct_option_id: Optional[str] = Field(None, alias="correctOptionId")
    correct_option_text: Optional[str] = Field(None, alias="correctOptionText")
    marks: Union[int, float]
    explanation: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)


class AnswerKeyResponse(BaseModel):
    content_id: str = Field(..., alias="contentId")
    title: str
    total_marks: Union[int, float] = Field(..., alias="totalMarks")
    question_count: int = Field(..., alias="questionCount")
    answers: List[AnswerKeyItem]

    model_config = ConfigDict(populate_by_name=True)


# =====================================================================
# Synchronization Validation Result
# =====================================================================

class QuestionAnswerSyncValidationResult(BaseModel):
    is_synchronized: bool = Field(..., alias="isSynchronized")
    question_count: int = Field(..., alias="questionCount")
    answer_count: int = Field(..., alias="answerCount")
    synchronized_question_ids: List[str] = Field(..., alias="synchronizedQuestionIds")
    missing_answer_question_ids: List[str] = Field(default_factory=list, alias="missingAnswerQuestionIds")
    orphaned_answer_question_ids: List[str] = Field(default_factory=list, alias="orphanedAnswerQuestionIds")
    discrepancies: List[str] = Field(default_factory=list)

    model_config = ConfigDict(populate_by_name=True)


# =====================================================================
# Deterministic Transformations & Synchronization Engine
# =====================================================================

def validate_canonical_questions(raw_questions: List[Any]) -> List[CanonicalQuestion]:
    """
    Validates a list of questions into canonical question models.
    Enforces uniqueness of questionId and individual question constraints.
    """
    if not isinstance(raw_questions, list):
        raise ValueError("Questions must be a list.")
    if len(raw_questions) == 0:
        raise ValueError("Questions list cannot be empty.")

    validated: List[CanonicalQuestion] = []
    seen_ids = set()

    for item in raw_questions:
        if not isinstance(item, dict):
            raise ValueError("Each question must be a dictionary.")
        # Handle 'id' or 'questionId'
        data = dict(item)
        if "questionId" not in data and "id" in data:
            data["questionId"] = data["id"]
        
        q = CanonicalQuestion.model_validate(data)
        if q.question_id in seen_ids:
            raise ValueError(f"Duplicate questionId '{q.question_id}' detected. Every question must have a unique questionId.")
        seen_ids.add(q.question_id)
        validated.append(q)

    return validated


def derive_question_paper_items(canonical_questions: List[CanonicalQuestion]) -> List[QuestionPaperItem]:
    """
    Produces the Question Paper representation from canonical questions.
    GUARANTEES: All answer information (correctOptionId, correctAnswer, explanation)
    is strictly stripped at the backend transformation layer.
    """
    items: List[QuestionPaperItem] = []
    for idx, q in enumerate(canonical_questions, start=1):
        sanitized_options: Optional[List[QuestionPaperOption]] = None
        if q.question_type == "mcq" and q.options:
            sanitized_options = [
                QuestionPaperOption(id=opt.id, text=opt.text)
                for opt in q.options
            ]

        items.append(
            QuestionPaperItem(
                question_id=q.question_id,
                order=idx,
                question=q.question,
                question_type=q.question_type,
                marks=q.marks,
                options=sanitized_options,
                bloom_level=q.bloom_level,
                difficulty=q.difficulty,
            )
        )
    return items


def derive_answer_key_items(canonical_questions: List[CanonicalQuestion]) -> List[AnswerKeyItem]:
    """
    Produces the Answer Key representation from canonical questions.
    GUARANTEES: Question Paper and Answer Key share the exact same questionId and order.
    """
    items: List[AnswerKeyItem] = []
    for idx, q in enumerate(canonical_questions, start=1):
        ans_text = ""
        correct_opt_id = None
        correct_opt_text = None

        if q.question_type == "mcq":
            correct_opt_id = q.correct_option_id
            ans_text = q.correct_option_id or ""
            if q.options and correct_opt_id:
                matching_opt = next((o for o in q.options if o.id == correct_opt_id), None)
                if matching_opt:
                    correct_opt_text = matching_opt.text
                    ans_text = f"{correct_opt_id}: {matching_opt.text}"
        else:
            ans_text = q.correct_answer or ""

        if not ans_text:
            raise ValueError(
                f"Question '{q.question_id}' of type '{q.question_type}' is missing required canonical answer data for answer key generation."
            )

        items.append(
            AnswerKeyItem(
                question_id=q.question_id,
                question_number=idx,
                question_type=q.question_type,
                answer=ans_text,
                correct_option_id=correct_opt_id,
                correct_option_text=correct_opt_text,
                marks=q.marks,
                explanation=q.explanation,
            )
        )
    return items


def validate_question_answer_synchronization(
    canonical_questions: List[CanonicalQuestion],
    canonical_answers: Optional[List[CanonicalAnswer]] = None,
) -> QuestionAnswerSyncValidationResult:
    """
    Validates synchronization between canonical questions and explicit/derived canonical answers.
    Enforces that:
    1. Every question has a corresponding answer with the exact same questionId.
    2. No answer references a nonexistent questionId.
    3. Questions and answers maintain 1:1 parity.
    """
    question_map = {q.question_id: q for q in canonical_questions}
    discrepancies: List[str] = []

    if canonical_answers is None:
        # Validate derived answers directly from questions
        missing_answers: List[str] = []
        synced_ids: List[str] = []
        for q in canonical_questions:
            if q.question_type == "mcq" and not q.correct_option_id:
                missing_answers.append(q.question_id)
                discrepancies.append(f"MCQ question '{q.question_id}' missing correctOptionId.")
            elif q.question_type in ("short_answer", "long_answer") and not q.correct_answer:
                missing_answers.append(q.question_id)
                discrepancies.append(f"Question '{q.question_id}' of type '{q.question_type}' missing correctAnswer.")
            else:
                synced_ids.append(q.question_id)

        is_sync = len(missing_answers) == 0 and len(discrepancies) == 0
        return QuestionAnswerSyncValidationResult(
            is_synchronized=is_sync,
            question_count=len(canonical_questions),
            answer_count=len(synced_ids),
            synchronized_question_ids=synced_ids,
            missing_answer_question_ids=missing_answers,
            orphaned_answer_question_ids=[],
            discrepancies=discrepancies,
        )

    # Validate against explicit answers list
    answer_map: Dict[str, CanonicalAnswer] = {}
    orphaned_answers: List[str] = []
    
    for ans in canonical_answers:
        if ans.question_id not in question_map:
            orphaned_answers.append(ans.question_id)
            discrepancies.append(f"Answer references non-existent questionId '{ans.question_id}'.")
        else:
            answer_map[ans.question_id] = ans

    missing_answers = []
    synced_ids = []
    for qid, q in question_map.items():
        if qid not in answer_map:
            missing_answers.append(qid)
            discrepancies.append(f"Question '{qid}' is missing a corresponding answer.")
        else:
            ans = answer_map[qid]
            # If MCQ, verify answer references valid option
            if q.question_type == "mcq" and q.options:
                option_ids = [opt.id for opt in q.options]
                if ans.answer not in option_ids:
                    discrepancies.append(
                        f"MCQ answer '{ans.answer}' for question '{qid}' does not match any valid option ID: {', '.join(option_ids)}"
                    )
            synced_ids.append(qid)

    is_sync = len(missing_answers) == 0 and len(orphaned_answers) == 0 and len(discrepancies) == 0
    return QuestionAnswerSyncValidationResult(
        is_synchronized=is_sync,
        question_count=len(canonical_questions),
        answer_count=len(canonical_answers),
        synchronized_question_ids=synced_ids,
        missing_answer_question_ids=missing_answers,
        orphaned_answer_question_ids=orphaned_answers,
        discrepancies=discrepancies,
    )


# =====================================================================
# B10 Question Normalization & Duplicate Detection Schemas
# =====================================================================

import unicodedata
import re
from difflib import SequenceMatcher

QUESTION_DUPLICATE_SIMILARITY_THRESHOLD: float = 0.80


def normalize_question_text(text: Optional[str]) -> str:
    """
    Normalizes question text for deterministic similarity comparison:
    - Unicode NFKC normalization
    - Lowercase
    - Strip leading/trailing punctuation and whitespace
    - Normalize repeated whitespace to single space
    - Remove harmless punctuation marks (?, !, ., ,, ;, :, ", ', `, ~) while preserving
      mathematical, scientific, and numerical symbols (+, -, *, /, =, ^, _, %, etc.)
    """
    if not text:
        return ""
    norm = unicodedata.normalize("NFKC", str(text))
    norm = norm.lower()
    norm = re.sub(r"^[\s\?\!\.\,\;\:\"\'\`\~]+|[\s\?\!\.\,\;\:\"\'\`\~]+$", "", norm)
    norm = re.sub(r"[\?\!\:\;\"\'\`]", "", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    return norm


def calculate_question_similarity(
    q1: str,
    q2: str,
    type1: Optional[str] = None,
    type2: Optional[str] = None,
    options1: Optional[List[Any]] = None,
    options2: Optional[List[Any]] = None,
) -> float:
    """
    Computes deterministic question similarity score in [0.0, 1.0].
    Question stem similarity is the primary metric.
    For MCQs, option equivalence is accounted for independent of option ordering.
    """
    norm1 = normalize_question_text(q1)
    norm2 = normalize_question_text(q2)

    if not norm1 and not norm2:
        return 1.0
    if not norm1 or not norm2:
        return 0.0

    stem_ratio = SequenceMatcher(None, norm1, norm2).ratio()

    # For MCQs with options, check options set similarity to handle reordered options
    if (
        type1 == "mcq"
        and type2 == "mcq"
        and options1
        and options2
        and isinstance(options1, list)
        and isinstance(options2, list)
    ):
        opts1_texts = set()
        for o in options1:
            txt = o.get("text") if isinstance(o, dict) else getattr(o, "text", str(o))
            if txt:
                opts1_texts.add(normalize_question_text(txt))

        opts2_texts = set()
        for o in options2:
            txt = o.get("text") if isinstance(o, dict) else getattr(o, "text", str(o))
            if txt:
                opts2_texts.add(normalize_question_text(txt))

        if opts1_texts and opts2_texts:
            intersection = len(opts1_texts.intersection(opts2_texts))
            union = len(opts1_texts.union(opts2_texts))
            jaccard = intersection / union if union > 0 else 0.0

            if stem_ratio >= 0.75 and jaccard >= 0.75:
                return round(max(stem_ratio, 0.90), 4)

    return round(stem_ratio, 4)


class QuestionDuplicateCandidate(BaseModel):
    question_id: str = Field(..., alias="questionId")
    content_id: str = Field(..., alias="contentId")
    question: str
    question_type: str = Field(..., alias="questionType")
    similarity_score: float = Field(..., alias="similarityScore")

    model_config = ConfigDict(populate_by_name=True)


class QuestionDuplicateCheckRequest(BaseModel):
    course_id: str = Field(..., alias="courseId", description="Course UUID to scope search within")
    content_id: Optional[str] = Field(None, alias="contentId", description="Optional Content UUID when editing existing content to exclude self")
    question_id: Optional[str] = Field(None, alias="questionId", description="Optional Question UUID/ID when editing existing question to exclude self")
    question: str = Field(..., min_length=1, description="Question prompt text to check for duplicates")
    question_type: str = Field("short_answer", alias="questionType", description="Question type: mcq, short_answer, long_answer")
    options: Optional[List[Any]] = Field(None, description="Optional MCQ options list")
    threshold: Optional[float] = Field(QUESTION_DUPLICATE_SIMILARITY_THRESHOLD, ge=0.0, le=1.0, description="Similarity threshold (default 0.80)")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @field_validator("course_id", mode="before")
    @classmethod
    def validate_course_id(cls, v: Any) -> str:
        if isinstance(v, (uuid.UUID, str)):
            val = str(v).strip()
            if not val:
                raise ValueError("courseId cannot be empty.")
            return val
        raise ValueError("courseId must be a valid string UUID.")

    @field_validator("question", mode="before")
    @classmethod
    def validate_question(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip()
            if not val:
                raise ValueError("Question text cannot be empty.")
            return val
        raise ValueError("Question text must be a non-empty string.")

    @field_validator("question_type", mode="before")
    @classmethod
    def validate_question_type(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower().replace("-", "_")
            if val in {"mcq", "short_answer", "long_answer"}:
                return val
            raise ValueError(f"Invalid questionType: '{v}'. Must be one of: mcq, short_answer, long_answer.")
        raise ValueError("questionType must be a non-empty string.")


class QuestionDuplicateCheckResponse(BaseModel):
    is_duplicate: bool = Field(..., alias="isDuplicate")
    similarity_score: float = Field(..., alias="similarityScore")
    matched_question_id: Optional[str] = Field(None, alias="matchedQuestionId")
    matched_content_id: Optional[str] = Field(None, alias="matchedContentId")
    matched_question: Optional[str] = Field(None, alias="matchedQuestion")
    question_type: str = Field(..., alias="questionType")
    matched_question_type: Optional[str] = Field(None, alias="matchedQuestionType")
    threshold: float = Field(QUESTION_DUPLICATE_SIMILARITY_THRESHOLD)
    candidates: List[QuestionDuplicateCandidate] = Field(default_factory=list)

    model_config = ConfigDict(populate_by_name=True)

