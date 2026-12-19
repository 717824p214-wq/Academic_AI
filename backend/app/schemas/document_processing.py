from typing import List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field, ConfigDict


class DocumentPageExtraction(BaseModel):
    """
    Structured extraction result for a single PDF page.
    1-based page numbering preserving page boundaries.
    """
    page_number: int = Field(..., alias="pageNumber", description="1-based page index")
    text: str = Field(..., description="Extracted and normalized text content for this page")
    character_count: int = Field(..., alias="characterCount", description="Character count of normalized text")
    word_count: int = Field(..., alias="wordCount", description="Word count of normalized text")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class DocumentExtractionResult(BaseModel):
    """
    Structured document extraction result (B12-A).
    Contains page-by-page extracted text, document metadata, extraction statistics,
    and non-sensitive processing diagnostics.
    Never exposes internal filesystem paths, database credentials, or secret keys.
    """
    document_id: str = Field(..., alias="documentId", description="Source document UUID")
    file_name: str = Field(..., alias="fileName", description="Original filename of the document")
    file_size: int = Field(..., alias="fileSize", description="Size in bytes")
    checksum_sha256: str = Field(..., alias="checksumSha256", description="Verified SHA-256 checksum")
    page_count: int = Field(..., alias="pageCount", description="Total number of pages processed")
    pages: List[DocumentPageExtraction] = Field(..., description="List of page extraction records")
    total_characters: int = Field(..., alias="totalCharacters", description="Sum of character counts across pages")
    total_words: int = Field(..., alias="totalWords", description="Sum of word counts across pages")
    has_extractable_text: bool = Field(..., alias="hasExtractableText", description="Whether any page contains readable text")
    extraction_method: str = Field(..., alias="extractionMethod", description="Extraction engine identifier")
    warnings: List[str] = Field(default_factory=list, description="Non-fatal warnings (e.g. empty/scanned pages)")
    processed_at: str = Field(..., alias="processedAt", description="ISO-8601 UTC timestamp of processing")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )
