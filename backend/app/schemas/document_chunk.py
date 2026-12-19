import uuid
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class DocumentChunkResponse(BaseModel):
    """
    Safe document chunk response schema (Module B12-B / B12-C).
    Provides foundation for future retrieval and RAG.
    Returns safe embedding metadata (hasEmbedding, embeddingModel, embeddingDimensions, embeddedAt)
    without unnecessarily exposing raw high-dimensional vector arrays.
    Never exposes internal filesystem paths or database credentials.
    """
    id: str
    source_document_id: str = Field(..., alias="sourceDocumentId")
    faculty_id: str = Field(..., alias="facultyId")
    course_id: Optional[str] = Field(None, alias="courseId")
    chunk_index: int = Field(..., alias="chunkIndex")
    text: str
    page_start: int = Field(..., alias="pageStart")
    page_end: int = Field(..., alias="pageEnd")
    character_count: int = Field(..., alias="characterCount")
    word_count: int = Field(..., alias="wordCount")
    checksum_sha256: str = Field(..., alias="checksumSha256")
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")

    # Safe embedding metadata (Module B12-C)
    has_embedding: bool = Field(False, alias="hasEmbedding")
    embedding_model: Optional[str] = Field(None, alias="embeddingModel")
    embedding_dimensions: Optional[int] = Field(None, alias="embeddingDimensions")
    embedded_at: Optional[str] = Field(None, alias="embeddedAt")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_chunk(cls, chunk) -> "DocumentChunkResponse":
        has_emb = bool(getattr(chunk, "embedding", None) is not None)
        emb_at = getattr(chunk, "embedded_at", None)
        return cls(
            id=str(chunk.id),
            sourceDocumentId=str(chunk.source_document_id),
            facultyId=str(chunk.faculty_id),
            courseId=str(chunk.course_id) if chunk.course_id else None,
            chunkIndex=chunk.chunk_index,
            text=chunk.text,
            pageStart=chunk.page_start,
            pageEnd=chunk.page_end,
            characterCount=chunk.character_count,
            wordCount=chunk.word_count,
            checksumSha256=chunk.checksum_sha256,
            createdAt=chunk.created_at.isoformat() if chunk.created_at else datetime.utcnow().isoformat(),
            updatedAt=chunk.updated_at.isoformat() if chunk.updated_at else datetime.utcnow().isoformat(),
            hasEmbedding=has_emb,
            embeddingModel=getattr(chunk, "embedding_model", None),
            embeddingDimensions=getattr(chunk, "embedding_dimensions", None),
            embeddedAt=emb_at.isoformat() if emb_at else None,
        )


class DocumentChunkPaginationMeta(BaseModel):
    page: int
    limit: int
    total: int
    total_pages: int = Field(..., alias="totalPages")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class DocumentChunkListResponse(BaseModel):
    """
    Standard paginated response envelope for document chunks.
    """
    items: List[DocumentChunkResponse]
    total: int
    page: int
    limit: int
    total_pages: int = Field(..., alias="totalPages")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class DocumentChunkProcessingSummary(BaseModel):
    """
    Summary returned after processing document chunks.
    """
    document_id: str = Field(..., alias="documentId")
    total_chunks: int = Field(..., alias="totalChunks")
    total_characters: int = Field(..., alias="totalCharacters")
    total_words: int = Field(..., alias="totalWords")
    page_count: int = Field(..., alias="pageCount")
    chunk_size: int = Field(..., alias="chunkSize")
    chunk_overlap: int = Field(..., alias="chunkOverlap")
    processed_at: str = Field(..., alias="processedAt")
    status: str
    chunks: List[DocumentChunkResponse]

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class DocumentEmbeddingSummary(BaseModel):
    """
    Summary returned after processing vector embeddings for document chunks (Module B12-C).
    """
    document_id: str = Field(..., alias="documentId")
    chunk_count: int = Field(..., alias="chunkCount")
    embedded_count: int = Field(..., alias="embeddedCount")
    skipped_count: int = Field(..., alias="skippedCount")
    failed_count: int = Field(..., alias="failedCount")
    provider: str
    model: str
    dimensions: int
    processed_at: str = Field(..., alias="processedAt")
    status: str

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

