import uuid
import logging
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select
from fastapi import HTTPException, status

from app.models.course import Course
from app.models.source_document import SourceDocument
from app.schemas.ai_generation import AIGenerationRequest
from app.schemas.retrieval import RetrievalSearchRequest, RetrievalResult
from app.schemas.rag import GroundingMetadata, GroundingSourceItem
from app.services.retrieval_service import retrieval_service
from app.services.rag_context_service import rag_context_service

logger = logging.getLogger("edugen.rag_service")


class RAGService:
    """
    Dedicated Retrieval-Augmented Generation (RAG) Orchestration Service (Module B13).
    
    Coordinates:
    1. Validation of RAG request parameters and course/source-document ownership scopes.
    2. Construction of semantic retrieval query from pedagogical parameters.
    3. Multi-document or course-scoped retrieval using B12-D RetrievalService.
    4. Assembly of prompt-injection-defended, budget-limited grounded context.
    5. Production of GroundingMetadata for provenance and persistence.
    """

    def construct_retrieval_query(self, request: AIGenerationRequest) -> str:
        """
        Builds a deterministic, focused query string from the generation request.
        """
        parts = [request.generation_prompt.strip()]
        
        # Add academic focus keywords if available
        if request.bloom_level:
            parts.append(f"Bloom taxonomy: {request.bloom_level}")
        if request.difficulty:
            parts.append(f"Difficulty: {request.difficulty}")
        if request.additional_instructions and request.additional_instructions.strip():
            # Include concise additional guidance (up to 200 chars)
            clean_add = request.additional_instructions.strip()[:200]
            parts.append(clean_add)
            
        return " - ".join(parts)

    def prepare_rag_context(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        request: AIGenerationRequest,
        provider_name: Optional[str] = None,
    ) -> Tuple[str, GroundingMetadata]:
        """
        Executes retrieval and prepares grounded context for AI generation.
        
        Enforces:
        - Strict faculty ownership on course and all requested source documents.
        - Alignment between course and source documents.
        - Fail-closed behavior: if useRag is True and 0 relevant chunks are found,
          raises HTTP 422 with a controlled message explaining no relevant source material.
        - Prompt injection defense wrapping.
        - Character budget enforcement.
        """
        try:
            course_uuid = uuid.UUID(request.course_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid course UUID format.",
            )

        # 1. Validate Course Ownership (returns 404 on cross-faculty/nonexistent)
        course = db.query(Course).filter(
            Course.id == course_uuid,
            Course.faculty_id == faculty_id,
        ).first()
        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found or does not belong to authenticated faculty.",
            )

        # 2. Validate Source Documents Scoping
        validated_docs: List[SourceDocument] = []
        doc_filename_map: Dict[str, str] = {}
        
        if request.source_document_ids:
            for doc_id_str in request.source_document_ids:
                try:
                    d_uuid = uuid.UUID(doc_id_str.strip())
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Malformed source document UUID: '{doc_id_str}'.",
                    )
                doc = db.query(SourceDocument).filter(
                    SourceDocument.id == d_uuid,
                    SourceDocument.faculty_id == faculty_id,
                    SourceDocument.status != "deleted",
                ).first()
                if not doc:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Source document '{doc_id_str}' not found or does not belong to authenticated faculty.",
                    )
                if doc.course_id is not None and doc.course_id != course_uuid:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Source document '{doc_id_str}' is associated with a different course.",
                    )
                validated_docs.append(doc)
                doc_filename_map[str(doc.id)] = doc.file_name
        else:
            # Query all active documents in this course to map filenames
            course_docs = db.query(SourceDocument).filter(
                SourceDocument.course_id == course_uuid,
                SourceDocument.faculty_id == faculty_id,
                SourceDocument.status != "deleted",
            ).all()
            for cd in course_docs:
                doc_filename_map[str(cd.id)] = cd.file_name

        # 3. Build Retrieval Query
        retrieval_query = self.construct_retrieval_query(request)
        top_k = request.retrieval_top_k or 5
        threshold = request.retrieval_similarity_threshold

        # 4. Perform Retrieval
        # If specific source documents were requested, we search across them
        retrieved_chunks: List[RetrievalResult] = []
        if request.source_document_ids:
            # Multi-document retrieval: search each document and merge/sort by similarity
            merged_results: List[RetrievalResult] = []
            for doc in validated_docs:
                search_req = RetrievalSearchRequest(
                    query=retrieval_query,
                    courseId=str(course_uuid),
                    sourceDocumentId=str(doc.id),
                    topK=top_k,
                    similarityThreshold=threshold,
                )
                res = retrieval_service.search_chunks(
                    db=db,
                    faculty_id=faculty_id,
                    request=search_req,
                    provider_name=provider_name,
                )
                merged_results.extend(res.results)

            # Sort merged results by similarity DESC, then chunkId ASC
            merged_results.sort(key=lambda r: (-r.similarity, r.chunk_id))
            retrieved_chunks = merged_results[:top_k]
        else:
            # Search across all embedded chunks in this course
            search_req = RetrievalSearchRequest(
                query=retrieval_query,
                courseId=str(course_uuid),
                sourceDocumentId=None,
                topK=top_k,
                similarityThreshold=threshold,
            )
            res = retrieval_service.search_chunks(
                db=db,
                faculty_id=faculty_id,
                request=search_req,
                provider_name=provider_name,
            )
            retrieved_chunks = res.results

        # 5. Fail Closed Policy: if useRag is True, require at least one relevant chunk
        if not retrieved_chunks:
            logger.warning(
                f"RAG fail-closed: No relevant document chunks found for query '{retrieval_query}' "
                f"in course {course_uuid} (threshold: {threshold})."
            )
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "RAG grounding failed: No relevant source document passages found for the requested topic. "
                    "Ensure source documents are uploaded, processed into chunks with embeddings, "
                    "or adjust the similarity threshold."
                ),
            )

        # 6. Assemble Grounded Context with Prompt Injection Defense and Budget
        context_str, source_items, was_truncated, char_count = rag_context_service.assemble_grounded_context(
            retrieved_chunks=retrieved_chunks,
            doc_filename_map=doc_filename_map,
        )

        metadata = GroundingMetadata(
            enabled=True,
            query=retrieval_query,
            resultCount=len(source_items),
            sources=source_items,
            retrievalTopK=top_k,
            similarityThreshold=threshold,
            contextCharacterCount=char_count,
            truncated=was_truncated,
        )

        return context_str, metadata


rag_service = RAGService()
