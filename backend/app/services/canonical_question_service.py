"""
Canonical Question & Answer Key Synchronization Service.
Implements B9-A & B9-B operations:
- Extraction of canonical questions from Content (Assessment, MCQ)
- Deterministic Question Paper generation with complete answer data exclusion
- Deterministic Answer Key generation sharing the identical stable questionId
- Question ↔ Answer synchronization validation and parity enforcement
"""

import logging
import uuid
from typing import List, Dict, Any, Optional
from sqlalchemy import select, and_
from sqlalchemy.orm import Session

from app.models.content import Content
from app.services.content_service import content_service
from app.schemas.canonical_question import (
    CanonicalOption,
    CanonicalQuestion,
    CanonicalAnswer,
    QuestionPaperItem,
    QuestionPaperResponse,
    AnswerKeyItem,
    AnswerKeyResponse,
    QuestionAnswerSyncValidationResult,
    QuestionDuplicateCandidate,
    QuestionDuplicateCheckResponse,
    QUESTION_DUPLICATE_SIMILARITY_THRESHOLD,
    calculate_question_similarity,
    validate_canonical_questions,
    derive_question_paper_items,
    derive_answer_key_items,
    validate_question_answer_synchronization,
)

logger = logging.getLogger("edugen.canonical_question_service")


class CanonicalQuestionService:
    """
    Manages canonical questions, question paper representations,
    answer key representations, and strict question-answer synchronization.
    """

    def extract_canonical_questions_from_content(self, content: Content) -> List[CanonicalQuestion]:
        """
        Extracts canonical questions from a Content entity.
        Supports both 'assessment' and 'mcq' content types.
        Raises ValueError if content does not contain question data.
        """
        content_data = content.content_data or {}

        if content.content_type == "assessment":
            questions_data = content_data.get("questions")
            if not questions_data or not isinstance(questions_data, list):
                raise ValueError("Assessment does not contain any questions to derive question paper or answer key.")
            return validate_canonical_questions(questions_data)

        elif content.content_type == "mcq":
            # If wrapped in questions list
            if "questions" in content_data and isinstance(content_data["questions"], list) and content_data["questions"]:
                return validate_canonical_questions(content_data["questions"])

            # Single direct MCQ
            question_text = content_data.get("question") or content.title
            options_raw = content_data.get("options") or []
            correct_option_id = content_data.get("correctOptionId")
            marks = content_data.get("marks", 1)
            explanation = content_data.get("explanation")

            if not question_text:
                raise ValueError("MCQ content is missing 'question' prompt.")

            canonical_options = []
            for opt in options_raw:
                if isinstance(opt, dict):
                    canonical_options.append(CanonicalOption(id=str(opt.get("id")), text=str(opt.get("text", ""))))

            q_id = str(content_data.get("questionId") or content_data.get("id") or f"q_{content.id.hex[:8]}")
            canonical_q = CanonicalQuestion(
                question_id=q_id,
                question=question_text,
                question_type="mcq",
                marks=marks,
                options=canonical_options,
                correct_option_id=str(correct_option_id) if correct_option_id is not None else None,
                explanation=explanation,
                bloom_level=content.bloom_level,
                difficulty=content.difficulty,
            )
            return [canonical_q]

        else:
            raise ValueError(
                f"Content type '{content.content_type}' does not contain questions for Question Paper or Answer Key generation."
            )

    def get_question_paper(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
    ) -> QuestionPaperResponse:
        """
        Produces the Question Paper representation for a content item owned by faculty.
        Strictly excludes all answer information (correctOptionId, answers, explanations).
        Enforces faculty ownership via content_service.
        """
        content = content_service.get_content_by_id(db, faculty_id, content_id)
        canonical_questions = self.extract_canonical_questions_from_content(content)
        paper_items = derive_question_paper_items(canonical_questions)

        total_marks = sum(item.marks for item in paper_items)
        content_data = content.content_data or {}
        duration_minutes = content_data.get("durationMinutes")

        logger.info(
            f"Derived Question Paper for content {content_id} (faculty {faculty_id}) with {len(paper_items)} questions"
        )

        return QuestionPaperResponse(
            content_id=str(content.id),
            title=content.title,
            total_marks=total_marks,
            duration_minutes=duration_minutes,
            question_count=len(paper_items),
            questions=paper_items,
        )

    def get_answer_key(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
    ) -> AnswerKeyResponse:
        """
        Produces the Answer Key representation from the SAME canonical questions.
        Guarantees that every item in the answer key uses the exact same questionId as the Question Paper.
        Enforces faculty ownership via content_service.
        """
        content = content_service.get_content_by_id(db, faculty_id, content_id)
        canonical_questions = self.extract_canonical_questions_from_content(content)
        answer_items = derive_answer_key_items(canonical_questions)

        total_marks = sum(item.marks for item in answer_items)

        logger.info(
            f"Derived Answer Key for content {content_id} (faculty {faculty_id}) with {len(answer_items)} answers"
        )

        return AnswerKeyResponse(
            content_id=str(content.id),
            title=f"Answer Key - {content.title}",
            total_marks=total_marks,
            question_count=len(answer_items),
            answers=answer_items,
        )

    def validate_content_sync(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
    ) -> QuestionAnswerSyncValidationResult:
        """
        Validates synchronization between canonical questions and answers for a content item.
        Enforces faculty ownership.
        """
        content = content_service.get_content_by_id(db, faculty_id, content_id)
        canonical_questions = self.extract_canonical_questions_from_content(content)
        return validate_question_answer_synchronization(canonical_questions)

    def check_question_duplicate(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        question_text: str,
        question_type: str,
        options: Optional[List[Any]] = None,
        exclude_content_id: Optional[uuid.UUID] = None,
        exclude_question_id: Optional[str] = None,
        threshold: float = QUESTION_DUPLICATE_SIMILARITY_THRESHOLD,
    ) -> QuestionDuplicateCheckResponse:
        """
        Deterministically checks whether a canonical question is a duplicate of an existing question
        owned by the authenticated faculty within the specified course.
        
        Enforces strict faculty isolation and course scoping:
        - Only searches content belonging to faculty_id and course_id.
        - Excludes self (both content-level and question-level exclusions).
        - Deterministically calculates similarity and returns candidate details.
        """
        # Validate course ownership
        content_service.validate_course_ownership(db, faculty_id, course_id)

        # Query all assessment and mcq contents owned by this faculty in this course
        stmt = (
            select(Content)
            .where(
                and_(
                    Content.faculty_id == faculty_id,
                    Content.course_id == course_id,
                    Content.content_type.in_(["assessment", "mcq"]),
                )
            )
        )
        existing_contents = list(db.execute(stmt).scalars().all())

        candidates: List[QuestionDuplicateCandidate] = []

        for c in existing_contents:
            try:
                c_questions = self.extract_canonical_questions_from_content(c)
            except Exception:
                continue

            for cq in c_questions:
                # Self-duplicate exclusion:
                # 1. If updating within same content and same question_id:
                if exclude_content_id and c.id == exclude_content_id:
                    if exclude_question_id and cq.question_id == exclude_question_id:
                        continue
                    elif not exclude_question_id:
                        continue

                # 2. If same questionId is provided in check request, exclude it from being its own duplicate
                if exclude_question_id and cq.question_id == exclude_question_id:
                    continue

                # Calculate similarity
                sim_score = calculate_question_similarity(
                    q1=question_text,
                    q2=cq.question,
                    type1=question_type,
                    type2=cq.question_type,
                    options1=options,
                    options2=cq.options,
                )

                if sim_score >= threshold:
                    candidates.append(
                        QuestionDuplicateCandidate(
                            question_id=cq.question_id,
                            content_id=str(c.id),
                            question=cq.question,
                            question_type=cq.question_type,
                            similarity_score=sim_score,
                        )
                    )

        # Order candidates deterministically:
        # 1. highest similarity score descending
        # 2. question_id ascending
        candidates.sort(key=lambda x: (-x.similarity_score, x.question_id))

        if candidates:
            best = candidates[0]
            return QuestionDuplicateCheckResponse(
                is_duplicate=True,
                similarity_score=best.similarity_score,
                matched_question_id=best.question_id,
                matched_content_id=best.content_id,
                matched_question=best.question,
                question_type=question_type,
                matched_question_type=best.question_type,
                threshold=threshold,
                candidates=candidates,
            )

        return QuestionDuplicateCheckResponse(
            is_duplicate=False,
            similarity_score=0.0,
            matched_question_id=None,
            matched_content_id=None,
            matched_question=None,
            question_type=question_type,
            matched_question_type=None,
            threshold=threshold,
            candidates=[],
        )


canonical_question_service = CanonicalQuestionService()
