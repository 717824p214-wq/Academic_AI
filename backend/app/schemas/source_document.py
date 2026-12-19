from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, field_validator
from app.schemas.common import PaginationMeta


class SourceDocumentBase(BaseModel):
    course_id: Optional[str] = Field(None, alias="courseId", description="Associated course ID")
    purpose: str = Field(
        "general_academic_source",
        description="Purpose of source document (e.g. course_syllabus, faculty_notes, reference_material, mcq_source, etc.)"
    )
    description: Optional[str] = Field(None, description="Optional faculty description/notes")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class SourceDocumentCreate(SourceDocumentBase):
    """
    Schema for creating a source document via multipart/form-data.
    """
    pass


class SourceDocumentUpdate(BaseModel):
    """
    Permitted fields for updating source document metadata.
    Does not allow changing id, faculty_id, checksum, storage_key, or stored_file_name.
    """
    course_id: Optional[str] = Field(None, alias="courseId")
    purpose: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )


class SourceDocumentResponse(BaseModel):
    """
    Safe source document metadata response schema.
    Matches frontend expectations and camelCase serialization.
    Never exposes internal filesystem paths or storage secrets.
    """
    id: str
    faculty_id: str = Field(..., alias="facultyId")
    course_id: Optional[str] = Field(None, alias="courseId")
    file_name: str = Field(..., alias="fileName")
    file_type: str = Field("pdf", alias="fileType")
    mime_type: str = Field("application/pdf", alias="mimeType")
    file_size: int = Field(..., alias="fileSize")
    checksum_sha256: str = Field(..., alias="checksumSha256")
    purpose: str
    description: Optional[str] = None
    status: str
    uploaded_at: str = Field(..., alias="uploadedAt")
    updated_at: str = Field(..., alias="updatedAt")

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    @classmethod
    def from_orm_doc(cls, doc) -> "SourceDocumentResponse":
        return cls(
            id=str(doc.id),
            facultyId=str(doc.faculty_id),
            courseId=str(doc.course_id) if doc.course_id else None,
            fileName=doc.file_name,
            fileType=doc.file_type,
            mimeType=doc.mime_type,
            fileSize=doc.file_size,
            checksumSha256=doc.checksum_sha256,
            purpose=doc.purpose,
            description=doc.description,
            status=doc.status,
            uploadedAt=doc.created_at.isoformat() if doc.created_at else datetime.utcnow().isoformat(),
            updatedAt=doc.updated_at.isoformat() if doc.updated_at else datetime.utcnow().isoformat(),
        )


class SourceDocumentListResponse(BaseModel):
    """
    Standard paginated response envelope for faculty source documents.
    """
    items: List[SourceDocumentResponse]
    pagination: PaginationMeta
    total: int
