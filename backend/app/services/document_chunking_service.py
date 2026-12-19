import uuid
import hashlib
import logging
import re
from datetime import datetime, timezone
from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy import select, delete, func
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.core.config import settings
from app.models.source_document import SourceDocument
from app.models.document_chunk import DocumentChunk
from app.schemas.document_chunk import (
    DocumentChunkResponse,
    DocumentChunkProcessingSummary,
)
from app.services.document_processing_service import document_processing_service

logger = logging.getLogger("edugen.document_chunking")


def split_text_into_chunks(
    text: str,
    page_spans: List[Dict[str, int]],
    chunk_size: int = 4000,
    chunk_overlap: int = 400,
) -> List[Dict[str, Any]]:
    """
    Deterministic chunking algorithm respecting natural boundaries in prioritized order:
    1. Paragraph boundary (\n\n)
    2. Line boundary (\n)
    3. Sentence boundary (.!? followed by whitespace)
    4. Whitespace boundary (space/tab)
    5. Hard character boundary

    Preserves Unicode, academic symbols, numbers, punctuation, and casing.
    Returns zero chunks if text is empty or only whitespace.
    Guarantees monotonic advancement (strictly avoids infinite loops on overlap).
    Accurately maps page_start and page_end from page_spans.
    """
    if not text or not text.strip():
        return []

    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than 0")
    if chunk_overlap < 0:
        raise ValueError("chunk_overlap must be non-negative")
    if chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be smaller than chunk_size")

    chunks: List[Dict[str, Any]] = []
    text_len = len(text)
    start = 0
    chunk_index = 0

    def get_page_at(char_offset: int) -> int:
        for span in page_spans:
            if span["start"] <= char_offset < span["end"]:
                return span["page"]
        return page_spans[-1]["page"] if page_spans else 1

    while start < text_len:
        max_end = min(start + chunk_size, text_len)
        cut = max_end

        if max_end < text_len:
            window_start = max(start + 1, start + chunk_overlap)
            search_window = text[window_start:max_end]

            # 1. Paragraph boundary (\n\n)
            p_idx = search_window.rfind("\n\n")
            if p_idx != -1:
                cut = window_start + p_idx + 2
            else:
                # 2. Line boundary (\n)
                l_idx = search_window.rfind("\n")
                if l_idx != -1:
                    cut = window_start + l_idx + 1
                else:
                    # 3. Sentence boundary (.!? followed by whitespace or line end)
                    sent_matches = list(re.finditer(r"[.!?][ \t\n]+", search_window))
                    if sent_matches:
                        last_sent = sent_matches[-1]
                        cut = window_start + last_sent.end()
                    else:
                        # 4. Whitespace boundary
                        ws_matches = list(re.finditer(r"[ \t\n]+", search_window))
                        if ws_matches:
                            last_ws = ws_matches[-1]
                            cut = window_start + last_ws.end()
                        else:
                            # Fallback search across full window [start + 1, max_end]
                            full_window = text[start + 1:max_end]
                            fb_ws = list(re.finditer(r"[ \t\n]+", full_window))
                            if fb_ws:
                                cut = start + 1 + fb_ws[-1].end()
                            else:
                                # 5. Hard character boundary
                                cut = max_end

        # Ensure cut bounds
        cut = max(start + 1, min(cut, text_len))
        chunk_text = text[start:cut].strip()

        if chunk_text:
            page_start = get_page_at(start)
            page_end = get_page_at(max(start, cut - 1))
            if page_end < page_start:
                page_end = page_start

            checksum = hashlib.sha256(chunk_text.encode("utf-8")).hexdigest()
            words = chunk_text.split()

            chunks.append({
                "chunk_index": chunk_index,
                "text": chunk_text,
                "page_start": page_start,
                "page_end": page_end,
                "character_count": len(chunk_text),
                "word_count": len(words),
                "checksum_sha256": checksum,
            })
            chunk_index += 1

        if cut >= text_len:
            break

        # Advance start with overlap
        next_start = cut - chunk_overlap
        if next_start <= start:
            next_start = start + 1
        if next_start >= text_len:
            break
        start = next_start

    return chunks


class DocumentChunkingService:
    """
    Service for deterministic chunking and persistence of faculty-owned source PDF documents (Module B12-B).
    Provides foundation for future retrieval without embedding or vector dependencies.
    """

    def process_document_chunks(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        chunk_size: Optional[int] = None,
        chunk_overlap: Optional[int] = None,
    ) -> DocumentChunkProcessingSummary:
        """
        Processes a faculty-owned source document into persistent chunks:
        1. Verifies faculty owns document (404 on cross-faculty).
        2. Validates chunk configuration parameters.
        3. Invokes B12-A extraction (reusing existing extraction pipeline).
        4. Deterministically chunks extracted text with natural boundaries.
        5. Validates all chunk metadata.
        6. Atomically replaces existing chunks in PostgreSQL.
        7. Returns processing summary.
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

        # 2. Resolve and validate chunking configuration
        effective_chunk_size = chunk_size if chunk_size is not None else settings.DOCUMENT_CHUNK_SIZE
        effective_chunk_overlap = chunk_overlap if chunk_overlap is not None else settings.DOCUMENT_CHUNK_OVERLAP

        if effective_chunk_size <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="DOCUMENT_CHUNK_SIZE must be greater than 0.",
            )
        if effective_chunk_overlap < 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="DOCUMENT_CHUNK_OVERLAP must be non-negative.",
            )
        if effective_chunk_overlap >= effective_chunk_size:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="DOCUMENT_CHUNK_OVERLAP must be smaller than DOCUMENT_CHUNK_SIZE.",
            )

        # 3. Invoke B12-A extraction
        extraction_result = document_processing_service.extract_document_text(
            db=db,
            document_id=str(document_id),
            faculty_id=faculty_id,
        )

        # 4. Prepare combined text and page offset mapping
        combined_text_parts: List[str] = []
        page_spans: List[Dict[str, int]] = []
        current_offset = 0

        for page in extraction_result.pages:
            p_text = page.text
            if p_text:
                if combined_text_parts:
                    # Add paragraph separator between pages
                    separator = "\n\n"
                    combined_text_parts.append(separator)
                    current_offset += len(separator)

                start_pos = current_offset
                combined_text_parts.append(p_text)
                current_offset += len(p_text)
                end_pos = current_offset
                page_spans.append({
                    "start": start_pos,
                    "end": end_pos,
                    "page": page.page_number,
                })

        full_text = "".join(combined_text_parts)

        # 5. Deterministically split into chunks
        chunk_dicts = split_text_into_chunks(
            text=full_text,
            page_spans=page_spans,
            chunk_size=effective_chunk_size,
            chunk_overlap=effective_chunk_overlap,
        )

        # 6. Instantiate and validate DocumentChunk models in memory
        new_chunk_models: List[DocumentChunk] = []
        now = datetime.now(timezone.utc)

        for item in chunk_dicts:
            chunk_obj = DocumentChunk(
                id=uuid.uuid4(),
                source_document_id=doc.id,
                faculty_id=doc.faculty_id,
                course_id=doc.course_id,
                chunk_index=item["chunk_index"],
                text=item["text"],
                page_start=item["page_start"],
                page_end=item["page_end"],
                character_count=item["character_count"],
                word_count=item["word_count"],
                checksum_sha256=item["checksum_sha256"],
                created_at=now,
                updated_at=now,
            )
            new_chunk_models.append(chunk_obj)

        # 7. Atomic database replacement
        # Delete existing chunks and insert new ones inside the current transaction
        try:
            db.query(DocumentChunk).filter(DocumentChunk.source_document_id == doc.id).delete(synchronize_session=False)
            if new_chunk_models:
                db.add_all(new_chunk_models)
            db.commit()
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to persist chunks for document {document_id}: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to save document chunks to database.",
            )

        # 8. Construct response summary
        total_chars = sum(c.character_count for c in new_chunk_models)
        total_words = sum(c.word_count for c in new_chunk_models)
        chunk_responses = [DocumentChunkResponse.from_orm_chunk(c) for c in new_chunk_models]

        return DocumentChunkProcessingSummary(
            documentId=str(doc.id),
            totalChunks=len(new_chunk_models),
            totalCharacters=total_chars,
            totalWords=total_words,
            pageCount=extraction_result.page_count,
            chunkSize=effective_chunk_size,
            chunkOverlap=effective_chunk_overlap,
            processedAt=now.isoformat(),
            status="processed",
            chunks=chunk_responses,
        )

    def list_document_chunks(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        page: int = 1,
        limit: int = 50,
    ) -> Tuple[List[DocumentChunk], int, int]:
        """
        Lists chunks for a source document, ordered deterministically by chunk_index ASC.
        Enforces faculty ownership (404 on cross-faculty).
        """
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

        if page < 1:
            page = 1
        if limit < 1:
            limit = 50
        limit = min(limit, 200)

        total = db.query(DocumentChunk).filter(
            DocumentChunk.source_document_id == document_id,
        ).count()

        total_pages = (total + limit - 1) // limit if total > 0 else 0
        offset = (page - 1) * limit

        chunks = (
            db.query(DocumentChunk)
            .filter(DocumentChunk.source_document_id == document_id)
            .order_by(DocumentChunk.chunk_index.asc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return chunks, total, total_pages

    def get_document_chunk(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        chunk_id: uuid.UUID,
    ) -> DocumentChunk:
        """
        Retrieves a single chunk by ID.
        Enforces faculty ownership and source document / chunk relationship validation (404 if mismatched).
        """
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

        chunk = db.query(DocumentChunk).filter(
            DocumentChunk.id == chunk_id,
            DocumentChunk.source_document_id == document_id,
            DocumentChunk.faculty_id == faculty_id,
        ).first()

        if not chunk:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document chunk not found.",
            )

        return chunk


document_chunking_service = DocumentChunkingService()
