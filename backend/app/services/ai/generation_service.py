import uuid
import json
import hashlib
import logging
from typing import Optional, Dict, Any, List
from sqlalchemy import select, and_
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.content import Content
from app.models.source_document import SourceDocument
from app.services.content_service import content_service
from app.services.canonical_question_service import canonical_question_service
from app.schemas.canonical_question import (
    CanonicalQuestion,
    derive_question_paper_items,
    derive_answer_key_items,
    validate_question_answer_synchronization,
)
from app.schemas.content import (
    validate_mcq_payload,
    validate_assessment_payload,
    validate_activity_payload,
    validate_learning_material_payload,
)
from app.schemas.ai_generation import (
    AIGenerationRequest,
    AIGenerationResponse,
    AIGenerationUsage,
)
from app.schemas.rag import GroundingMetadata
from app.services.rag_service import rag_service
from app.core.config import settings
from app.services.ai.base import BaseAIProvider
from app.services.ai.mock_provider import MockAIProvider

logger = logging.getLogger("edugen.ai_generation_service")


def get_default_provider() -> BaseAIProvider:
    """
    Selects the active AI provider based on server configuration:
    - 'gemini': uses real GeminiAIProvider
    - 'mock' (default): uses deterministic MockAIProvider
    """
    provider_name = getattr(settings, "AI_PROVIDER", "mock").lower().strip()
    if provider_name == "gemini":
        from app.services.ai.gemini_provider import GeminiAIProvider
        return GeminiAIProvider()
    return MockAIProvider()


def compute_request_fingerprint(request: AIGenerationRequest) -> str:
    """
    Computes a deterministic cryptographic fingerprint (SHA-256) of normalized
    generation request parameters. Never includes secrets or tokens.
    """
    raw_data = {
        "courseId": request.course_id.strip(),
        "contentType": request.content_type.strip(),
        "generationPrompt": request.generation_prompt.strip(),
        "questionCount": request.question_count,
        "difficulty": request.difficulty,
        "bloomLevel": request.bloom_level,
        "language": (request.language or "English").strip(),
        "marks": request.marks,
        "durationMinutes": request.duration_minutes,
        "sourceDocumentIds": sorted(request.source_document_ids or []),
        "additionalInstructions": (request.additional_instructions or "").strip(),
        "useRag": bool(request.use_rag),
        "retrievalTopK": request.retrieval_top_k,
        "retrievalSimilarityThreshold": request.retrieval_similarity_threshold,
    }
    encoded = json.dumps(raw_data, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


class AIGenerationService:
    """
    Production AI Generation Service (B11-C).
    Orchestrates:
    1. Faculty authorization & Course ownership validation
    2. Source document ownership validation
    3. Idempotent request tracking and safe replay
    4. Provider invocation (Gemini / Mock)
    5. B8 Structured content validation
    6. B9 Canonical question / answer key synchronization
    7. B10 Content-level and Question-level duplicate detection
    8. Atomic Content persistence & generation metadata storage
    """

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider: BaseAIProvider = provider or get_default_provider()

    def set_provider(self, provider: BaseAIProvider) -> None:
        """Allows swapping the provider implementation (e.g. for testing or future Gemini integration)."""
        self.provider = provider

    def validate_source_documents(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        source_doc_ids: List[str],
    ) -> List[SourceDocument]:
        """
        Validates source document references:
        - Document must exist
        - Document must belong to authenticated faculty
        - If document is associated with a course, it must match the target course
        - Cross-faculty documents are strictly rejected with 404
        """
        validated_docs: List[SourceDocument] = []
        for doc_id_str in source_doc_ids:
            try:
                doc_uuid = uuid.UUID(doc_id_str.strip())
            except ValueError:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Malformed source document UUID: '{doc_id_str}'.",
                )

            stmt = select(SourceDocument).where(SourceDocument.id == doc_uuid)
            doc = db.execute(stmt).scalar_one_or_none()

            # Strict faculty ownership enforcement
            if not doc or doc.faculty_id != faculty_id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Source document '{doc_id_str}' not found or does not belong to authenticated faculty.",
                )

            # Course alignment enforcement
            if doc.course_id is not None and doc.course_id != course_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Source document '{doc_id_str}' is associated with a different course.",
                )

            validated_docs.append(doc)

        return validated_docs

    def _derive_title(self, request: AIGenerationRequest, content_data: Dict[str, Any]) -> str:
        if "title" in content_data and isinstance(content_data["title"], str) and content_data["title"].strip():
            return content_data["title"].strip()
        prompt_snip = request.generation_prompt.strip()[:60]
        ct_label = request.content_type.replace("_", " ").title()
        return f"{prompt_snip} ({ct_label})"

    def _derive_description(self, request: AIGenerationRequest, content_data: Dict[str, Any]) -> str:
        if "description" in content_data and isinstance(content_data["description"], str) and content_data["description"].strip():
            return content_data["description"].strip()
        return f"AI Generated {request.content_type.replace('_', ' ')} for: {request.generation_prompt.strip()[:100]}"

    def _derive_question_count(self, request: AIGenerationRequest, content_data: Dict[str, Any]) -> Optional[int]:
        if request.content_type == "mcq":
            if "questions" in content_data and isinstance(content_data["questions"], list):
                return len(content_data["questions"])
            return 1
        elif request.content_type == "assessment":
            if "questions" in content_data and isinstance(content_data["questions"], list):
                return len(content_data["questions"])
            return request.question_count
        return request.question_count

    def generate_content(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        request: AIGenerationRequest,
        idempotency_key: Optional[str] = None,
    ) -> AIGenerationResponse:
        """
        Coordinates full B11-C AI content generation:
        1. Validates faculty course ownership (404 on violation)
        2. Validates source document references (404/422 on violation)
        3. Checks idempotency: if key previously succeeded, replays existing Content
        4. Invokes provider
        5. Validates provider output against B8 content schemas
        6. Validates B9 canonical question & answer key synchronization
        7. Runs B10 duplicate detection (skips persistence if duplicate found)
        8. Atomically persists new Content record with safe metadata
        9. Returns normalized generation response
        """
        try:
            course_uuid = uuid.UUID(request.course_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid course UUID format.",
            )

        # 1. Course ownership validation (404 if not found or cross-faculty)
        course = content_service.validate_course_ownership(db, faculty_id, course_uuid)

        # 2. Source document validation
        source_docs: List[SourceDocument] = []
        if request.source_document_ids:
            source_docs = self.validate_source_documents(
                db=db,
                faculty_id=faculty_id,
                course_id=course_uuid,
                source_doc_ids=request.source_document_ids,
            )

        # 3. Idempotency Check & Fingerprinting
        request_fingerprint = compute_request_fingerprint(request)
        clean_idempotency_key = idempotency_key.strip() if idempotency_key and idempotency_key.strip() else None

        if clean_idempotency_key:
            stmt = select(Content).where(
                and_(
                    Content.faculty_id == faculty_id,
                    Content.generation_config["idempotencyKey"].astext == clean_idempotency_key,
                )
            )
            existing_content = db.execute(stmt).scalars().first()
            if existing_content:
                existing_fp = existing_content.generation_config.get("requestFingerprint")
                if existing_fp and existing_fp != request_fingerprint:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Idempotency key was previously used with different request parameters.",
                    )

                logger.info(
                    f"Idempotent replay for key '{clean_idempotency_key}' returning Content {existing_content.id}"
                )
                usage_data = existing_content.generation_config.get("usage")
                usage_model = AIGenerationUsage(**usage_data) if usage_data else None

                # Parse existing grounding if present in generation_config
                replayed_grounding: Optional[GroundingMetadata] = None
                if "rag" in existing_content.generation_config and existing_content.generation_config["rag"].get("enabled"):
                    rag_data = existing_content.generation_config["rag"]
                    replayed_grounding = GroundingMetadata(
                        enabled=True,
                        query=existing_content.generation_config.get("generationPrompt"),
                        resultCount=rag_data.get("resultCount", 0),
                        sources=rag_data.get("sources", []),
                        retrievalTopK=rag_data.get("retrievalTopK"),
                        similarityThreshold=rag_data.get("similarityThreshold"),
                        contextCharacterCount=rag_data.get("contextCharacterCount"),
                        truncated=rag_data.get("truncated", False),
                    )

                return AIGenerationResponse(
                    generationId=str(uuid.uuid4()),
                    status="completed",
                    contentType=existing_content.content_type,
                    content=existing_content.content_data,
                    metadata=existing_content.generation_config,
                    warnings=[],
                    provider=existing_content.generation_config.get("provider", self.provider.provider_name),
                    model=existing_content.generation_config.get("model", self.provider.default_model),
                    usage=usage_model,
                    contentId=str(existing_content.id),
                    duplicateDetected=False,
                    duplicateContentId=None,
                    idempotentReplay=True,
                    grounding=replayed_grounding,
                )

        # 4. Context preparation (including RAG orchestration when enabled)
        grounding_meta: Optional[GroundingMetadata] = None
        grounded_context_str: Optional[str] = None

        if request.use_rag:
            grounded_context_str, grounding_meta = rag_service.prepare_rag_context(
                db=db,
                faculty_id=faculty_id,
                request=request,
            )

        context: Dict[str, Any] = {
            "courseTitle": course.title,
            "courseCode": course.course_code,
            "department": course.department,
            "sourceDocumentCount": len(source_docs),
        }
        if grounded_context_str:
            context["grounded_context"] = grounded_context_str
            context["grounding_enabled"] = True

        # 5. Invoke provider
        try:
            raw_result = self.provider.generate(request=request, context=context)
        except HTTPException:
            # Preserve provider HTTP exceptions (e.g. 503, 502, 429)
            raise
        except Exception as e:
            logger.error(f"AI Provider error during generation: {e}", exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="AI provider encountered an error while generating content.",
            )

        raw_content = raw_result.get("content")
        if not raw_content or not isinstance(raw_content, dict):
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Provider returned invalid or empty content structure.",
            )

        # 6. B8 Schema validation against academic content contracts
        try:
            if request.content_type == "mcq":
                validated_content = validate_mcq_payload(raw_content)
            elif request.content_type == "assessment":
                validated_content = validate_assessment_payload(raw_content)
            elif request.content_type == "activity":
                validated_content = validate_activity_payload(raw_content)
            elif request.content_type == "learning_material":
                validated_content = validate_learning_material_payload(raw_content)
            else:
                raise ValueError(f"Unknown content type: {request.content_type}")
        except ValueError as err:
            logger.error(f"Generated content schema validation failed: {err}")
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Generated content failed schema validation: {str(err)}",
            )

        title = self._derive_title(request, validated_content)
        description = self._derive_description(request, validated_content)
        question_count = self._derive_question_count(request, validated_content)
        warnings: List[str] = list(raw_result.get("warnings", []))

        # 7. B9 Canonical Question / Answer Key Synchronization
        canonical_questions: List[CanonicalQuestion] = []
        if request.content_type in ("mcq", "assessment"):
            transient_content = Content(
                id=uuid.uuid4(),
                faculty_id=faculty_id,
                course_id=course_uuid,
                title=title,
                content_type=request.content_type,
                status="generated",
                content_data=validated_content,
                bloom_level=request.bloom_level,
                difficulty=request.difficulty,
            )
            try:
                canonical_questions = canonical_question_service.extract_canonical_questions_from_content(
                    transient_content
                )
            except Exception as e:
                logger.error(f"Failed to extract canonical questions: {e}")
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Canonical question extraction failed: {str(e)}",
                )

            sync_result = validate_question_answer_synchronization(canonical_questions)
            if not sync_result.is_synchronized:
                logger.error(f"Question-answer synchronization validation failed: {sync_result.discrepancies}")
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Question-answer synchronization failed: {'; '.join(sync_result.discrepancies)}",
                )

            # Verify Paper and Key generation parity
            try:
                paper_items = derive_question_paper_items(canonical_questions)
                key_items = derive_answer_key_items(canonical_questions)
                if len(paper_items) != len(key_items):
                    raise ValueError("Question Paper and Answer Key have different item counts.")
                for p, k in zip(paper_items, key_items):
                    if p.question_id != k.question_id:
                        raise ValueError(f"Question ID mismatch between Paper ({p.question_id}) and Key ({k.question_id}).")
            except Exception as e:
                logger.error(f"Question Paper / Answer Key derivation failed: {e}")
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Question Paper and Answer Key consistency validation failed: {str(e)}",
                )

        # Usage parsing
        usage_data = raw_result.get("usage")
        usage_model: Optional[AIGenerationUsage] = None
        if usage_data and isinstance(usage_data, dict):
            usage_model = AIGenerationUsage(
                promptTokens=usage_data.get("promptTokens", 0),
                completionTokens=usage_data.get("completionTokens", 0),
                totalTokens=usage_data.get("totalTokens", 0),
            )

        # Safe Generation Config (Strictly NO secrets, keys, or raw embeddings)
        safe_generation_config: Dict[str, Any] = {
            "provider": raw_result.get("provider", self.provider.provider_name),
            "model": raw_result.get("model", self.provider.default_model),
            "contentType": request.content_type,
            "questionCount": question_count,
            "difficulty": request.difficulty,
            "bloomLevel": request.bloom_level,
            "language": request.language or "English",
            "marks": request.marks,
            "durationMinutes": request.duration_minutes,
            "sourceDocumentIds": request.source_document_ids or [],
            "additionalInstructions": request.additional_instructions,
            "requestFingerprint": request_fingerprint,
        }
        if request.use_rag and grounding_meta:
            safe_generation_config["rag"] = {
                "enabled": True,
                "retrievalTopK": grounding_meta.retrieval_top_k,
                "similarityThreshold": grounding_meta.similarity_threshold,
                "resultCount": grounding_meta.result_count,
                "sourceDocumentIds": [s.source_document_id for s in grounding_meta.sources],
                "retrievedChunkIds": [s.chunk_id for s in grounding_meta.sources],
                "sources": [
                    {
                        "sourceDocumentId": s.source_document_id,
                        "chunkId": s.chunk_id,
                        "pageStart": s.page_start,
                        "pageEnd": s.page_end,
                        "similarity": s.similarity,
                        "fileName": s.file_name,
                    }
                    for s in grounding_meta.sources
                ],
                "contextCharacterCount": grounding_meta.context_character_count,
                "truncated": grounding_meta.truncated,
            }

        if clean_idempotency_key:
            safe_generation_config["idempotencyKey"] = clean_idempotency_key
        if usage_model:
            safe_generation_config["usage"] = usage_model.model_dump(by_alias=True)

        # 8. B10 Content-Level Duplicate Detection
        is_dup, sim_score, matched_id, matched_title = content_service.check_duplicate(
            db=db,
            faculty_id=faculty_id,
            course_id=course_uuid,
            content_type=request.content_type,
            title=title,
            content_data=validated_content,
        )

        if is_dup:
            logger.info(f"Duplicate content detected ({sim_score}) matching {matched_id}. Skipping persistence.")
            dup_warning = (
                f"Duplicate content detected: {round(sim_score * 100)}% similarity to existing content "
                f"'{matched_title}' (ID: {matched_id}). Content was not persisted."
            )
            warnings.append(dup_warning)
            return AIGenerationResponse(
                generationId=str(uuid.uuid4()),
                status="completed",
                contentType=request.content_type,
                content=validated_content,
                metadata=safe_generation_config,
                warnings=warnings,
                provider=raw_result.get("provider", self.provider.provider_name),
                model=raw_result.get("model", self.provider.default_model),
                usage=usage_model,
                contentId=None,
                duplicateDetected=True,
                duplicateContentId=matched_id,
                idempotentReplay=False,
                grounding=grounding_meta,
            )

        # Question-level duplicate detection for question-bearing content
        if request.content_type in ("mcq", "assessment"):
            for q in canonical_questions:
                try:
                    q_dup_res = canonical_question_service.check_question_duplicate(
                        db=db,
                        faculty_id=faculty_id,
                        course_id=course_uuid,
                        question_text=q.question,
                        question_type=q.question_type,
                        options=[{"id": o.id, "text": o.text} for o in q.options] if q.options else None,
                    )
                    if q_dup_res.is_duplicate:
                        warnings.append(
                            f"Question duplicate warning: question '{q.question[:40]}...' is "
                            f"{round(q_dup_res.similarity_score * 100)}% similar to existing question {q_dup_res.matched_question_id}."
                        )
                except Exception as e:
                    logger.warning(f"Question duplicate check encountered non-fatal error: {e}")

        # 9. Atomic Content Persistence
        new_content = Content(
            id=uuid.uuid4(),
            faculty_id=faculty_id,
            course_id=course_uuid,
            title=title,
            content_type=request.content_type,
            status="generated",
            description=description,
            difficulty=request.difficulty,
            bloom_level=request.bloom_level,
            language=request.language or "English",
            question_count=question_count,
            generation_config=safe_generation_config,
            content_data=validated_content,
            version_number=1,
        )

        try:
            db.add(new_content)
            db.commit()
            db.refresh(new_content)
            logger.info(f"Successfully persisted generated Content {new_content.id} (faculty {faculty_id})")
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to persist generated content: {e}", exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Database persistence error occurred while saving generated content.",
            )

        return AIGenerationResponse(
            generationId=str(uuid.uuid4()),
            status="completed",
            contentType=request.content_type,
            content=validated_content,
            metadata=safe_generation_config,
            warnings=warnings,
            provider=raw_result.get("provider", self.provider.provider_name),
            model=raw_result.get("model", self.provider.default_model),
            usage=usage_model,
            contentId=str(new_content.id),
            duplicateDetected=False,
            duplicateContentId=None,
            idempotentReplay=False,
            grounding=grounding_meta,
        )


# Singleton instance
ai_generation_service = AIGenerationService()
