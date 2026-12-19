import uuid
import logging
from datetime import datetime, timezone
from typing import Optional, List
from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.core.config import settings
from app.models.source_document import SourceDocument
from app.models.document_chunk import DocumentChunk
from app.schemas.document_chunk import DocumentEmbeddingSummary
from app.services.embeddings.base import BaseEmbeddingProvider
from app.services.embeddings.mock_provider import MockEmbeddingProvider
from app.services.embeddings.gemini_provider import GeminiEmbeddingProvider

logger = logging.getLogger("edugen.embedding_service")


class EmbeddingService:
    """
    Service responsible for vector embedding generation and safe PostgreSQL persistence (Module B12-C).
    Provides foundation for future retrieval without embedding or vector dependencies.
    """

    def __init__(self):
        self._mock_provider = MockEmbeddingProvider(
            model_name="mock-embedding-v1",
            dimensions=settings.EMBEDDING_DIMENSIONS,
        )
        self._gemini_provider = GeminiEmbeddingProvider(
            api_key=settings.GEMINI_API_KEY,
            model_name=settings.EMBEDDING_MODEL,
            dimensions=settings.EMBEDDING_DIMENSIONS,
            base_url=settings.GEMINI_API_BASE_URL,
            timeout_seconds=settings.EMBEDDING_TIMEOUT_SECONDS,
        )

    def get_provider(self, provider_name: Optional[str] = None) -> BaseEmbeddingProvider:
        """
        Resolves the appropriate embedding provider based on explicit parameter or app settings.
        """
        chosen = (provider_name or settings.EMBEDDING_PROVIDER).lower()
        if chosen == "gemini":
            return self._gemini_provider
        elif chosen == "mock":
            return self._mock_provider
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown embedding provider: '{chosen}'. Allowed values are 'mock' or 'gemini'.",
            )

    def embed_document_chunks(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        provider_name: Optional[str] = None,
    ) -> DocumentEmbeddingSummary:
        """
        Processes vector embeddings for existing persistent chunks of a faculty-owned source document:
        1. Validates source document existence and faculty ownership (404 on cross-faculty).
        2. Retrieves existing persistent chunks ordered deterministically by chunk_index ASC.
        3. Normalizes and validates chunk text inputs.
        4. Invokes embedding provider to generate vectors.
        5. Validates vector dimensions and formats.
        6. Atomically updates document_chunks rows with pgvector string and safe metadata.
        7. Returns summary.
        """
        # 1. Verify document existence and faculty ownership
        doc = db.query(SourceDocument).filter(
            SourceDocument.id == document_id,
            SourceDocument.faculty_id == faculty_id,
            SourceDocument.status != "deleted",
        ).first()

        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Source document not found.",
            )

        # 2. Retrieve existing chunks for this document
        chunks = (
            db.query(DocumentChunk)
            .filter(
                DocumentChunk.source_document_id == document_id,
                DocumentChunk.faculty_id == faculty_id,
            )
            .order_by(DocumentChunk.chunk_index.asc())
            .all()
        )

        provider = self.get_provider(provider_name)
        now = datetime.now(timezone.utc)

        if not chunks:
            return DocumentEmbeddingSummary(
                documentId=str(document_id),
                chunkCount=0,
                embeddedCount=0,
                skippedCount=0,
                failedCount=0,
                provider=provider.provider_name,
                model=provider.model_name,
                dimensions=provider.dimensions,
                processedAt=now.isoformat(),
                status="processed",
            )

        # 3. Generate vectors in batch / sequential
        # Validate all vectors before persisting to avoid partial/inconsistent state
        texts = [c.text for c in chunks]
        vectors = provider.embed_texts(texts)

        if len(vectors) != len(chunks):
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Embedding provider returned vector count mismatch.",
            )

        for i, vec in enumerate(vectors):
            if len(vec) != provider.dimensions:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Vector dimension mismatch at index {i}: expected {provider.dimensions}, got {len(vec)}.",
                )

        # 4. Atomic PostgreSQL update
        try:
            for chunk_obj, vec in zip(chunks, vectors):
                # pgvector expects format '[0.1,0.2,...]'
                vec_str = "[" + ",".join(str(v) for v in vec) + "]"
                chunk_obj.embedding = vec_str
                chunk_obj.embedding_model = provider.model_name
                chunk_obj.embedding_dimensions = provider.dimensions
                chunk_obj.embedded_at = now
                chunk_obj.updated_at = now

            db.commit()
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to persist embeddings for document {document_id}: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to save chunk embeddings to database.",
            )

        return DocumentEmbeddingSummary(
            documentId=str(document_id),
            chunkCount=len(chunks),
            embeddedCount=len(chunks),
            skippedCount=0,
            failedCount=0,
            provider=provider.provider_name,
            model=provider.model_name,
            dimensions=provider.dimensions,
            processedAt=now.isoformat(),
            status="processed",
        )


embedding_service = EmbeddingService()
