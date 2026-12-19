import uuid
import hashlib
import logging
import os
from typing import Optional, List, Tuple
from sqlalchemy import select, func, or_, and_
from sqlalchemy.orm import Session
from fastapi import HTTPException, status, UploadFile

from app.core.config import settings
from app.models.source_document import SourceDocument
from app.models.course import Course
from app.schemas.source_document import SourceDocumentUpdate
from app.services.storage_service import BaseStorageService, storage_service

logger = logging.getLogger("edugen.source_document_service")


class SourceDocumentService:
    """
    Service layer for faculty-owned PDF source document operations.
    Enforces faculty ownership, course ownership, PDF file validation,
    SHA-256 calculation, and coordinated storage transaction safety.
    """

    def __init__(self, storage: Optional[BaseStorageService] = None):
        self.storage = storage or storage_service

    def validate_pdf_content(self, file_name: str, content: bytes, mime_type: Optional[str] = None) -> None:
        """
        Validates file extension, MIME type, and magic bytes (%PDF-).
        Rejects invalid or non-PDF files.
        """
        # 1. Filename extension check
        ext = os.path.splitext(file_name.lower())[1]
        if ext != ".pdf":
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Only PDF files (.pdf) are permitted as source documents.",
            )

        # 2. MIME type check if supplied
        if mime_type and mime_type.lower() not in ["application/pdf", "application/x-pdf"]:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Invalid media type. Document must be application/pdf.",
            )

        # 3. File size check
        max_bytes = settings.MAX_SOURCE_DOCUMENT_SIZE_MB * 1024 * 1024
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {settings.MAX_SOURCE_DOCUMENT_SIZE_MB}MB.",
            )

        # 4. Magic bytes verification (PDF signature %PDF-)
        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid PDF content: file header does not contain valid PDF magic bytes (%PDF-).",
            )

    def validate_course_ownership(self, db: Session, faculty_id: uuid.UUID, course_id: Optional[uuid.UUID]) -> Optional[Course]:
        """
        Verifies that if course_id is provided, the course exists and belongs
        to the authenticated faculty member.
        Cross-faculty course association is strictly blocked.
        """
        if not course_id:
            return None

        stmt = select(Course).where(Course.id == course_id)
        course = db.execute(stmt).scalar_one_or_none()

        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Specified course not found.",
            )

        if course.faculty_id != faculty_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found or does not belong to authenticated faculty.",
            )

        return course

    def compute_sha256(self, content: bytes) -> str:
        """Computes hexadecimal SHA-256 checksum of document bytes."""
        hasher = hashlib.sha256()
        hasher.update(content)
        return hasher.hexdigest()

    def generate_storage_key(self, faculty_id: uuid.UUID, doc_uuid: uuid.UUID) -> Tuple[str, str]:
        """
        Generates safe collision-resistant storage filename and internal storage key.
        Storage key format: faculty/{faculty_id}/documents/{doc_uuid}.pdf
        """
        stored_file_name = f"{doc_uuid}.pdf"
        storage_key = f"faculty/{faculty_id}/documents/{stored_file_name}"
        return stored_file_name, storage_key

    def create_document(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        file_name: str,
        content: bytes,
        mime_type: Optional[str] = "application/pdf",
        course_id: Optional[uuid.UUID] = None,
        purpose: str = "general_academic_source",
        description: Optional[str] = None,
    ) -> SourceDocument:
        """
        Validates PDF, verifies course ownership, generates storage key,
        stores the physical file, and creates the SourceDocument DB record.
        Cleans up stored file if DB commit fails.
        """
        # Validate content and size
        self.validate_pdf_content(file_name, content, mime_type)

        # Validate course association
        if course_id:
            self.validate_course_ownership(db, faculty_id, course_id)

        # Generate identifiers and checksum
        doc_uuid = uuid.uuid4()
        checksum = self.compute_sha256(content)
        file_size = len(content)
        stored_file_name, storage_key = self.generate_storage_key(faculty_id, doc_uuid)

        # Save physical file to storage
        try:
            self.storage.save(storage_key, content)
        except Exception as e:
            logger.error(f"Storage save failed: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to store source document file.",
            )

        # Create database metadata record
        doc = SourceDocument(
            id=doc_uuid,
            faculty_id=faculty_id,
            course_id=course_id,
            file_name=file_name,
            stored_file_name=stored_file_name,
            file_type="pdf",
            mime_type="application/pdf",
            file_size=file_size,
            storage_key=storage_key,
            checksum_sha256=checksum,
            purpose=purpose or "general_academic_source",
            description=description,
            status="active",
        )

        try:
            db.add(doc)
            db.commit()
            db.refresh(doc)
            return doc
        except Exception as e:
            db.rollback()
            # Clean up orphaned physical file
            self.storage.delete(storage_key)
            logger.error(f"Database insertion failed, cleaned up physical file: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to record source document metadata.",
            )

    def get_document_by_id(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
    ) -> SourceDocument:
        """
        Retrieves a single SourceDocument.
        Enforces faculty ownership: returns 404 if not found or owned by another faculty.
        """
        stmt = select(SourceDocument).where(
            and_(
                SourceDocument.id == document_id,
                SourceDocument.faculty_id == faculty_id,
                SourceDocument.status != "deleted",
            )
        )
        doc = db.execute(stmt).scalar_one_or_none()
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Source document not found.",
            )
        return doc

    def list_documents(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: Optional[uuid.UUID] = None,
        purpose: Optional[str] = None,
        status_filter: Optional[str] = None,
        search: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[SourceDocument], int]:
        """
        Returns paginated list of source documents owned by the faculty with filters.
        """
        base_filters = [
            SourceDocument.faculty_id == faculty_id,
        ]

        if status_filter and status_filter.lower() != "all":
            base_filters.append(SourceDocument.status == status_filter.lower())
        else:
            base_filters.append(SourceDocument.status != "deleted")

        if course_id:
            base_filters.append(SourceDocument.course_id == course_id)

        if purpose:
            base_filters.append(SourceDocument.purpose == purpose)

        if search and search.strip():
            term = f"%{search.strip()}%"
            base_filters.append(
                or_(
                    SourceDocument.file_name.ilike(term),
                    SourceDocument.description.ilike(term),
                    SourceDocument.purpose.ilike(term),
                )
            )

        # Count total
        count_stmt = select(func.count(SourceDocument.id)).where(and_(*base_filters))
        total = db.execute(count_stmt).scalar() or 0

        # Query items
        query = (
            select(SourceDocument)
            .where(and_(*base_filters))
            .order_by(SourceDocument.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list(db.execute(query).scalars().all())

        return items, total

    def update_document_metadata(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        update_data: SourceDocumentUpdate,
    ) -> SourceDocument:
        """
        Updates metadata fields (course_id, purpose, description, status).
        Validates course ownership if course_id changed.
        """
        doc = self.get_document_by_id(db, faculty_id, document_id)

        data = update_data.model_dump(exclude_unset=True)

        if "course_id" in data or "courseId" in data:
            c_id = data.get("course_id") or data.get("courseId")
            if c_id:
                try:
                    parsed_cid = uuid.UUID(c_id) if isinstance(c_id, str) else c_id
                    self.validate_course_ownership(db, faculty_id, parsed_cid)
                    doc.course_id = parsed_cid
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail="Invalid course UUID format.",
                    )
            else:
                doc.course_id = None

        if "purpose" in data and data["purpose"] is not None:
            doc.purpose = data["purpose"]

        if "description" in data:
            doc.description = data["description"]

        if "status" in data and data["status"] is not None:
            if data["status"] in ["uploaded", "active", "deleted"]:
                doc.status = data["status"]

        db.commit()
        db.refresh(doc)
        return doc

    def replace_document_file(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
        file_name: str,
        content: bytes,
        mime_type: Optional[str] = "application/pdf",
    ) -> SourceDocument:
        """
        Replaces the physical PDF file for an existing source document.
        Validates new PDF, writes to storage first, updates metadata,
        and deletes old storage file only upon success.
        Preserves document ID and associations.
        """
        doc = self.get_document_by_id(db, faculty_id, document_id)
        self.validate_pdf_content(file_name, content, mime_type)

        old_storage_key = doc.storage_key
        new_checksum = self.compute_sha256(content)
        new_file_size = len(content)

        # Generate a new safe storage key to avoid caching issues
        stored_file_name, new_storage_key = self.generate_storage_key(faculty_id, uuid.uuid4())

        # Save new file first
        try:
            self.storage.save(new_storage_key, content)
        except Exception as e:
            logger.error(f"Failed to store replacement PDF: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to store replacement PDF file.",
            )

        # Update document record
        doc.file_name = file_name
        doc.stored_file_name = stored_file_name
        doc.storage_key = new_storage_key
        doc.checksum_sha256 = new_checksum
        doc.file_size = new_file_size
        doc.mime_type = "application/pdf"

        try:
            db.commit()
            db.refresh(doc)
        except Exception as e:
            db.rollback()
            self.storage.delete(new_storage_key)
            logger.error(f"Failed to update metadata during replacement: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update document metadata for replacement.",
            )

        # Clean up old file after successful commit
        if old_storage_key != new_storage_key:
            self.storage.delete(old_storage_key)

        return doc

    def delete_document(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        document_id: uuid.UUID,
    ) -> bool:
        """
        Deletes source document and removes physical storage file.
        Enforces faculty ownership.
        """
        doc = self.get_document_by_id(db, faculty_id, document_id)
        storage_key = doc.storage_key

        # Delete database record
        try:
            db.delete(doc)
            db.commit()
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to delete document from database: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete document metadata.",
            )

        # Remove physical file from storage
        self.storage.delete(storage_key)
        return True


source_document_service = SourceDocumentService()
