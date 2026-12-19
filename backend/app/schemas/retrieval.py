from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict, field_validator


class RetrievalSearchRequest(BaseModel):
    """
    Search request schema for semantic vector retrieval over document chunks (Module B12-D).
    Allows faculty to search their owned source documents using semantic similarity.
    """
    query: str = Field(..., min_length=1, max_length=5000, description="Semantic search query text")
    course_id: Optional[str] = Field(None, alias="courseId", description="Optional course UUID scoping filter")
    source_document_id: Optional[str] = Field(None, alias="sourceDocumentId", description="Optional source document UUID scoping filter")
    top_k: int = Field(5, alias="topK", ge=1, le=50, description="Maximum number of relevant chunks to retrieve (1 to 50)")
    similarity_threshold: Optional[float] = Field(None, alias="similarityThreshold", ge=0.0, le=1.0, description="Optional minimum cosine similarity threshold [0.0, 1.0]")

    @field_validator("query")
    @classmethod
    def validate_query(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Query text cannot be empty or whitespace only.")
        return v.strip()

    model_config = ConfigDict(
        populate_by_name=True,
        extra="forbid",
    )


class RetrievalResult(BaseModel):
    """
    Individual retrieved document chunk with semantic cosine similarity (Module B12-D).
    Never exposes internal file storage paths or raw vector embedding float arrays.
    """
    chunk_id: str = Field(..., alias="chunkId")
    source_document_id: str = Field(..., alias="sourceDocumentId")
    course_id: Optional[str] = Field(None, alias="courseId")
    chunk_index: int = Field(..., alias="chunkIndex")
    page_start: int = Field(..., alias="pageStart")
    page_end: int = Field(..., alias="pageEnd")
    text: str
    similarity: float = Field(..., ge=0.0, le=1.0)
    embedding_model: Optional[str] = Field(None, alias="embeddingModel")
    embedding_dimensions: Optional[int] = Field(None, alias="embeddingDimensions")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class RetrievalSearchResponse(BaseModel):
    """
    Top-level response envelope for semantic vector retrieval (Module B12-D).
    """
    query: str
    results: List[RetrievalResult]
    total: int

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )
