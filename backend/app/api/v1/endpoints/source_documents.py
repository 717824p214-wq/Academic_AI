import logging
import uuid
import os
from typing import Optional
from fastapi import (
    APIRouter,
    Depends,
    Query,
    Path,
    File,
    UploadFile,
    Form,
    status,
    HTTPException,
)
from fastapi.responses import StreamingResponse, Response
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.source_document import (
    SourceDocumentResponse,
    SourceDocumentListResponse,
    SourceDocumentUpdate,
)
from app.schemas.document_processing import DocumentExtractionResult
from app.schemas.document_chunk import (
    DocumentChunkResponse,
    DocumentChunkListResponse,
    DocumentChunkProcessingSummary,
    DocumentEmbeddingSummary,
)
from app.schemas.common import PaginationMeta
from app.services.source_document_service import source_document_service
from app.services.document_processing_service import document_processing_service
from app.services.document_chunking_service import document_chunking_service
from app.services.embedding_service import embedding_service


logger = logging.getLogger("edugen.source_document_endpoints")

router = APIRouter(prefix="/source-documents", tags=["Source Documents & PDF Management"])


@router.post(
    "",
    response_model=SourceDocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload Academic Source Document (PDF)",
    description="Uploads a PDF source document owned by the authenticated faculty, with optional course association.",
)
async def upload_source_document(
    file: UploadFile = File(..., description="PDF source document file"),
    course_id: Optional[str] = Form(None, alias="courseId", description="Optional course UUID to associate with"),
    purpose: str = Form("general_academic_source", description="Purpose of source document"),
    description: Optional[str] = Form(None, description="Optional document notes or description"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> SourceDocumentResponse:
    """
    Handles PDF upload.
    Validates PDF format, file size, verifies faculty & course ownership,
    saves file to storage, and records document metadata.
    """
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File is required and must have a valid filename.",
        )

    # Read binary content
    content = await file.read()

    # Parse course_id UUID if supplied
    parsed_course_id: Optional[uuid.UUID] = None
    if course_id and course_id.strip():
        try:
            parsed_course_id = uuid.UUID(course_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid course UUID format.",
            )

    doc = source_document_service.create_document(
        db=db,
        faculty_id=current_faculty.id,
        file_name=file.filename,
        content=content,
        mime_type=file.content_type or "application/pdf",
        course_id=parsed_course_id,
        purpose=purpose,
        description=description,
    )

    return SourceDocumentResponse.from_orm_doc(doc)


@router.get(
    "",
    response_model=SourceDocumentListResponse,
    summary="List Faculty Source Documents",
    description="Returns a paginated list of source documents owned by the authenticated faculty with filters.",
)
def list_source_documents(
    course_id: Optional[str] = Query(None, alias="courseId", description="Filter by course UUID"),
    purpose: Optional[str] = Query(None, description="Filter by purpose"),
    status: Optional[str] = Query(None, description="Filter by status (default active)"),
    search: Optional[str] = Query(None, description="Search by file name or description"),
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize", description="Items per page"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> SourceDocumentListResponse:
    """
    Lists documents owned by authenticated faculty. Cross-faculty documents are excluded.
    """
    parsed_course_id: Optional[uuid.UUID] = None
    if course_id and course_id.strip():
        try:
            parsed_course_id = uuid.UUID(course_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid course UUID format.",
            )

    items, total = source_document_service.list_documents(
        db=db,
        faculty_id=current_faculty.id,
        course_id=parsed_course_id,
        purpose=purpose,
        status_filter=status,
        search=search,
        page=page,
        page_size=page_size,
    )

    total_pages = (total + page_size - 1) // page_size if total > 0 else 0

    return SourceDocumentListResponse(
        items=[SourceDocumentResponse.from_orm_doc(d) for d in items],
        pagination=PaginationMeta(
            page=page,
            page_size=page_size,
            total_items=total,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_prev=page > 1,
        ),
        total=total,
    )


@router.get(
    "/{document_id}",
    response_model=SourceDocumentResponse,
    summary="Get Source Document Metadata",
    description="Returns metadata for a single source document owned by the authenticated faculty.",
)
def get_source_document(
    document_id: str = Path(..., description="Document UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> SourceDocumentResponse:
    """
    Retrieves metadata.
    Enforces faculty ownership: returns 404 if owned by another faculty.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    doc = source_document_service.get_document_by_id(db, current_faculty.id, doc_uuid)
    return SourceDocumentResponse.from_orm_doc(doc)


@router.get(
    "/{document_id}/download",
    summary="Download / View Stored PDF Document",
    description="Streams the raw PDF file for viewing or download. Requires faculty ownership.",
)
def download_source_document(
    document_id: str = Path(..., description="Document UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
):
    """
    Streams PDF content. Sets Content-Type: application/pdf and Content-Disposition.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    doc = source_document_service.get_document_by_id(db, current_faculty.id, doc_uuid)
    stream = source_document_service.storage.get_stream(doc.storage_key)

    filename_header = f'inline; filename="{doc.file_name}"'

    return StreamingResponse(
        stream,
        media_type="application/pdf",
        headers={
            "Content-Disposition": filename_header,
            "Content-Length": str(doc.file_size),
        },
    )


@router.patch(
    "/{document_id}",
    response_model=SourceDocumentResponse,
    summary="Update Source Document Metadata",
    description="Updates document metadata such as purpose, description, status, or course association.",
)
def update_source_document(
    payload: SourceDocumentUpdate,
    document_id: str = Path(..., description="Document UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> SourceDocumentResponse:
    """
    Updates document metadata. Validates course ownership if course association changed.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    doc = source_document_service.update_document_metadata(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        update_data=payload,
    )
    return SourceDocumentResponse.from_orm_doc(doc)


@router.put(
    "/{document_id}/file",
    response_model=SourceDocumentResponse,
    summary="Replace Source Document PDF",
    description="Replaces the physical PDF file for an existing source document record.",
)
async def replace_source_document_file(
    file: UploadFile = File(..., description="Replacement PDF file"),
    document_id: str = Path(..., description="Document UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> SourceDocumentResponse:
    """
    Replaces PDF file while keeping document ID and associations intact.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File is required and must have a valid filename.",
        )

    content = await file.read()

    doc = source_document_service.replace_document_file(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        file_name=file.filename,
        content=content,
        mime_type=file.content_type or "application/pdf",
    )
    return SourceDocumentResponse.from_orm_doc(doc)


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete Source Document",
    description="Deletes a source document database record and removes the physical storage file.",
)
def delete_source_document(
    document_id: str = Path(..., description="Document UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
):
    """
    Deletes document record and associated storage file.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    source_document_service.delete_document(db, current_faculty.id, doc_uuid)
    return {"success": True, "message": "Source document deleted successfully."}


@router.post(
    "/{document_id}/process",
    response_model=DocumentExtractionResult,
    status_code=status.HTTP_200_OK,
    summary="Process PDF & Extract Text (Foundation)",
    description="Processes a faculty-owned PDF source document: validates ownership, retrieves file from storage, extracts text page-by-page, normalizes Unicode and layout, and updates status to 'processed'.",
)
def process_source_document(
    document_id: str = Path(..., description="Document UUID to process"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DocumentExtractionResult:
    """
    Protected PDF text extraction endpoint (B12-A):
    - Authenticates faculty member.
    - Validates document existence and faculty ownership (404 on cross-faculty access).
    - Checks document is a valid PDF and exists in storage.
    - Verifies checksum integrity before processing.
    - Extracts text page-by-page preserving 1-based page numbers and boundaries.
    - Applies deterministic Unicode, whitespace, and structural normalization.
    - Returns structured extraction result with character/word metrics and non-fatal warnings.
    - Updates document status to 'processed'.
    - Never exposes raw storage paths, database credentials, or secret keys.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    return document_processing_service.process_source_document(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
    )


@router.post(
    "/{document_id}/chunks/process",
    response_model=DocumentChunkProcessingSummary,
    status_code=status.HTTP_200_OK,
    summary="Process Document Chunks (Foundation)",
    description="Processes a faculty-owned source PDF into deterministic, persistent text chunks in PostgreSQL (Module B12-B).",
)
def process_document_chunks(
    document_id: str = Path(..., description="Source document UUID to chunk"),
    chunk_size: Optional[int] = Query(None, alias="chunkSize", description="Optional chunk character size"),
    chunk_overlap: Optional[int] = Query(None, alias="chunkOverlap", description="Optional chunk overlap"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DocumentChunkProcessingSummary:
    """
    Protected document chunk processing endpoint (Module B12-B):
    - Authenticates faculty member.
    - Validates document existence and faculty ownership (404 on cross-faculty).
    - Invokes B12-A extraction.
    - Deterministically chunks text respecting natural boundaries (paragraph, line, sentence, whitespace, hard).
    - Atomically replaces old chunks in PostgreSQL.
    - Preserves previous valid chunks if reprocessing fails.
    - Never exposes server secrets or storage paths.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    return document_chunking_service.process_document_chunks(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )


@router.get(
    "/{document_id}/chunks",
    response_model=DocumentChunkListResponse,
    summary="List Document Chunks",
    description="Returns deterministically ordered (chunk_index ASC) persistent chunks for a faculty source document.",
)
def list_document_chunks(
    document_id: str = Path(..., description="Source document UUID"),
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(50, ge=1, le=200, description="Items per page"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DocumentChunkListResponse:
    """
    Lists chunks for a source document:
    - Enforces faculty ownership (404 if document doesn't exist or belongs to another faculty).
    - Returns deterministic chunk order (chunk_index ASC).
    - Standard pagination metadata.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    chunks, total, total_pages = document_chunking_service.list_document_chunks(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        page=page,
        limit=limit,
    )

    items = [DocumentChunkResponse.from_orm_chunk(c) for c in chunks]

    return DocumentChunkListResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        totalPages=total_pages,
    )


@router.get(
    "/{document_id}/chunks/{chunk_id}",
    response_model=DocumentChunkResponse,
    summary="Get Document Chunk Detail",
    description="Retrieves a single persistent chunk by ID with relationship and ownership verification.",
)
def get_document_chunk_detail(
    document_id: str = Path(..., description="Source document UUID"),
    chunk_id: str = Path(..., description="Document chunk UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DocumentChunkResponse:
    """
    Retrieves chunk detail:
    - Enforces faculty ownership.
    - Validates document/chunk relationship (404 if chunk does not belong to specified document).
    - Returns full chunk text, page boundaries, and SHA-256 checksum.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
        chunk_uuid = uuid.UUID(chunk_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document or chunk not found.",
        )

    chunk = document_chunking_service.get_document_chunk(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        chunk_id=chunk_uuid,
    )

    return DocumentChunkResponse.from_orm_chunk(chunk)


@router.post(
    "/{document_id}/embeddings/process",
    response_model=DocumentEmbeddingSummary,
    status_code=status.HTTP_200_OK,
    summary="Process Document Chunk Embeddings",
    description="Generates and persists vector embeddings for existing persistent chunks of a faculty-owned source document (Module B12-C).",
)
def process_document_embeddings(
    document_id: str = Path(..., description="Source document UUID to generate embeddings for"),
    provider: Optional[str] = Query(None, description="Optional provider override ('mock' or 'gemini')"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DocumentEmbeddingSummary:
    """
    Protected document chunk embeddings processing endpoint (Module B12-C):
    - Authenticates faculty member.
    - Validates source document existence and faculty ownership (404 on cross-faculty).
    - Retrieves existing persistent chunks (Module B12-B).
    - Normalizes chunk text input and invokes configured embedding provider (Mock or Gemini).
    - Validates vector dimensions and formats.
    - Atomically updates document_chunks table in PostgreSQL.
    - Preserves previous valid embeddings if generation fails.
    - Never exposes server secrets, API keys, or raw high-dimensional vector arrays.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source document not found.",
        )

    return embedding_service.embed_document_chunks(
        db=db,
        faculty_id=current_faculty.id,
        document_id=doc_uuid,
        provider_name=provider,
    )



