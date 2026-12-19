from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict


class GroundingSourceItem(BaseModel):
    """
    Provenance of an individual source chunk used in grounded RAG generation (Module B13).
    Safe metadata only - never exposes raw vector embeddings or internal filesystem paths.
    """
    source_document_id: str = Field(..., alias="sourceDocumentId")
    chunk_id: str = Field(..., alias="chunkId")
    course_id: Optional[str] = Field(None, alias="courseId")
    chunk_index: int = Field(..., alias="chunkIndex")
    page_start: int = Field(..., alias="pageStart")
    page_end: int = Field(..., alias="pageEnd")
    similarity: float = Field(..., ge=0.0, le=1.0)
    file_name: Optional[str] = Field(None, alias="fileName")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class GroundingMetadata(BaseModel):
    """
    Retrieval provenance and grounding metadata returned in AIGenerationResponse (Module B13).
    """
    enabled: bool = Field(default=False)
    query: Optional[str] = Field(default=None)
    result_count: int = Field(default=0, alias="resultCount")
    sources: List[GroundingSourceItem] = Field(default_factory=list)
    retrieval_top_k: Optional[int] = Field(default=None, alias="retrievalTopK")
    similarity_threshold: Optional[float] = Field(default=None, alias="similarityThreshold")
    context_character_count: Optional[int] = Field(default=None, alias="contextCharacterCount")
    truncated: bool = Field(default=False)

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )
