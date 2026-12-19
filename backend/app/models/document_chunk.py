import uuid
from typing import Optional, TYPE_CHECKING
from datetime import datetime
from sqlalchemy import String, Integer, Text, DateTime, ForeignKey, UniqueConstraint, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.source_document import SourceDocument
    from app.models.faculty import Faculty
    from app.models.course import Course


class DocumentChunk(BaseModel):
    """
    DocumentChunk database model representing persistent normalized text segments
    extracted from faculty-owned source PDF documents (Module B12-B).
    Provides foundation for future retrieval and RAG without embedding dependencies.
    Module B12-C adds persistent vector embedding storage and safe metadata.
    """
    __tablename__ = "document_chunks"

    # Source document relationship (cascades on document delete)
    source_document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("source_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Faculty ownership inheritance (cascades on faculty delete)
    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Course association inheritance (set null on course delete)
    course_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Deterministic chunk ordering (0-indexed per source document)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)

    # Extracted and normalized text content
    text: Mapped[str] = mapped_column(Text, nullable=False)

    # Page range boundaries in source document (1-based)
    page_start: Mapped[int] = mapped_column(Integer, nullable=False)
    page_end: Mapped[int] = mapped_column(Integer, nullable=False)

    # Metrics
    character_count: Mapped[int] = mapped_column(Integer, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False)

    # Deterministic cryptographic checksum of normalized text
    checksum_sha256: Mapped[str] = mapped_column(String(64), nullable=False)

    # Module B12-C: Vector Embedding & Safe Metadata
    # Uses pgvector vector type in PostgreSQL; mapped as Text/String in SQLAlchemy base if pgvector is not natively imported
    embedding: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    embedding_model: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    embedding_dimensions: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    embedded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Relationships
    source_document: Mapped["SourceDocument"] = relationship("SourceDocument", back_populates="chunks")
    faculty: Mapped["Faculty"] = relationship("Faculty")
    course: Mapped[Optional["Course"]] = relationship("Course")

    __table_args__ = (
        UniqueConstraint("source_document_id", "chunk_index", name="uq_document_chunks_doc_chunk_index"),
        Index("ix_document_chunks_doc_chunk_index", "source_document_id", "chunk_index"),
        Index("ix_document_chunks_faculty_source_doc", "faculty_id", "source_document_id"),
    )

