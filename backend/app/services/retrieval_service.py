import uuid
import logging
from typing import Optional, List
from sqlalchemy.orm import Session
from sqlalchemy import text
from fastapi import HTTPException, status

from app.core.config import settings
from app.models.course import Course
from app.models.source_document import SourceDocument
from app.schemas.retrieval import (
    RetrievalSearchRequest,
    RetrievalResult,
    RetrievalSearchResponse,
)
from app.services.embedding_service import embedding_service

logger = logging.getLogger("edugen.retrieval_service")


class RetrievalService:
    """
    Dedicated service for semantic vector retrieval over document chunks (Module B12-D).
    
    Guarantees:
    - Purely READ-ONLY: never mutates, creates, or deletes database records or updates timestamps.
    - Strict faculty isolation: only chunks belonging to documents owned by authenticated faculty are searchable.
    - Course & document scoping: enforces ownership on course and document filters (returns 404 for nonexistent/unauthorized scopes).
    - Scope mismatch safety: verifies that when both course and document are provided, the document belongs to that course.
    - pgvector cosine distance: executes vector similarity ordering directly in PostgreSQL using `<=>`.
    - Cosine similarity: derived as `similarity = 1 - (embedding <=> query_vector)` rounded to 6 decimal places.
    - Deterministic tie-breaking: ordered by `similarity DESC, chunk.id ASC`.
    - Safe metadata: never returns raw float vectors, storage filesystem keys, or backend secrets.
    """

    def search_chunks(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        request: RetrievalSearchRequest,
        provider_name: Optional[str] = None,
    ) -> RetrievalSearchResponse:
        """
        Executes semantic vector retrieval using pgvector in PostgreSQL.
        """
        # 1. Validate Query
        query_text = request.query.strip()
        if not query_text:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Query text cannot be empty or whitespace only.",
            )

        # 2. Validate Top-K
        top_k = request.top_k
        if top_k < 1 or top_k > 50:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="top_k must be between 1 and 50.",
            )

        # 3. Validate Similarity Threshold if provided
        if request.similarity_threshold is not None:
            if request.similarity_threshold < 0.0 or request.similarity_threshold > 1.0:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="similarity_threshold must be between 0.0 and 1.0.",
                )

        # 4. Validate Scoping (Course and Source Document)
        course_uuid: Optional[uuid.UUID] = None
        if request.course_id:
            try:
                course_uuid = uuid.UUID(request.course_id)
            except ValueError:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Course not found.",
                )
            course = db.query(Course).filter(
                Course.id == course_uuid,
                Course.faculty_id == faculty_id,
            ).first()
            if not course:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Course not found.",
                )

        doc_uuid: Optional[uuid.UUID] = None
        if request.source_document_id:
            try:
                doc_uuid = uuid.UUID(request.source_document_id)
            except ValueError:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Source document not found.",
                )
            doc = db.query(SourceDocument).filter(
                SourceDocument.id == doc_uuid,
                SourceDocument.faculty_id == faculty_id,
                SourceDocument.status != "deleted",
            ).first()
            if not doc:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Source document not found.",
                )

            # If both course and document are supplied, verify document belongs to that course
            if course_uuid and doc.course_id != course_uuid:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Source document is not associated with the specified course.",
                )

        # 5. Generate Query Vector using configured Embedding Provider
        provider = embedding_service.get_provider(provider_name)
        try:
            query_vector = provider.embed_text(query_text)
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Failed to generate query embedding: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to generate embedding for search query.",
            )

        # Verify dimension matches configured requirement
        if len(query_vector) != provider.dimensions:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Query vector dimension mismatch: expected {provider.dimensions}, got {len(query_vector)}.",
            )

        query_vector_str = "[" + ",".join(str(v) for v in query_vector) + "]"

        # 6. Build SQL Query for pgvector cosine distance
        # PostgreSQL pgvector operator: `<=>` (cosine distance)
        # Cosine similarity: `1 - (c.embedding <=> :query_vector)`
        # Primary order: similarity DESC (i.e. distance ASC)
        # Deterministic secondary order: c.id ASC
        where_clauses = [
            "c.faculty_id = :faculty_id",
            "c.embedding IS NOT NULL",
            "d.status != 'deleted'",
        ]
        params = {
            "faculty_id": str(faculty_id),
            "query_vector": query_vector_str,
            "top_k": top_k,
        }

        if course_uuid:
            where_clauses.append("c.course_id = :course_id")
            params["course_id"] = str(course_uuid)

        if doc_uuid:
            where_clauses.append("c.source_document_id = :doc_id")
            params["doc_id"] = str(doc_uuid)

        if request.similarity_threshold is not None:
            # similarity >= threshold  <=>  1 - distance >= threshold  <=>  distance <= 1 - threshold
            # We can directly filter by similarity expression in SQL
            where_clauses.append("(1 - (c.embedding <=> :query_vector::vector)) >= :threshold")
            params["threshold"] = request.similarity_threshold

        where_sql = " AND ".join(where_clauses)

        sql_query = f"""
            SELECT 
                c.id AS chunk_id,
                c.source_document_id,
                c.course_id,
                c.chunk_index,
                c.page_start,
                c.page_end,
                c.text,
                ROUND((1 - (c.embedding <=> :query_vector::vector))::numeric, 6) AS similarity,
                c.embedding_model,
                c.embedding_dimensions
            FROM document_chunks c
            JOIN source_documents d ON d.id = c.source_document_id
            WHERE {where_sql}
            ORDER BY (c.embedding <=> :query_vector::vector) ASC, c.id ASC
            LIMIT :top_k
        """

        try:
            raw_results = db.execute(text(sql_query), params).mappings().all()
        except Exception as e:
            logger.error(f"PostgreSQL pgvector query error: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Database vector search execution failed.",
            )

        retrieval_results: List[RetrievalResult] = []
        for row in raw_results:
            sim = float(row["similarity"])
            # Clamp similarity to [0.0, 1.0] for floating point precision edge cases
            clamped_sim = max(0.0, min(1.0, sim))
            retrieval_results.append(
                RetrievalResult(
                    chunkId=str(row["chunk_id"]),
                    sourceDocumentId=str(row["source_document_id"]),
                    courseId=str(row["course_id"]) if row["course_id"] else None,
                    chunkIndex=row["chunk_index"],
                    pageStart=row["page_start"],
                    pageEnd=row["page_end"],
                    text=row["text"],
                    similarity=clamped_sim,
                    embeddingModel=row["embedding_model"],
                    embeddingDimensions=row["embedding_dimensions"],
                )
            )

        return RetrievalSearchResponse(
            query=query_text,
            results=retrieval_results,
            total=len(retrieval_results),
        )


retrieval_service = RetrievalService()
