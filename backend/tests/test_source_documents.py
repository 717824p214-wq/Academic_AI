import uuid
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.models.source_document import SourceDocument
from app.services.source_document_service import source_document_service


def _create_test_faculty(db: Session, email: str, name: str) -> Faculty:
    faculty = Faculty(
        full_name=name,
        institutional_email=email,
        institution_id="inst-1",
        institution_name="Demo Institute of Technology",
        department="Computer Science & Engineering",
        designation="Professor",
        faculty_id=f"FAC-{uuid.uuid4().hex[:6]}",
        password_hash=hash_password("SecurePassword@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(faculty)
    db.commit()
    db.refresh(faculty)
    return faculty


def _create_test_course(db: Session, faculty_id: uuid.UUID, code: str, title: str) -> Course:
    course = Course(
        faculty_id=faculty_id,
        course_code=code,
        title=title,
        department="Computer Science",
        status="active",
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


VALID_PDF_BYTES = b"%PDF-1.4\n%Academic Test PDF Content\n%%EOF"


def test_source_document_model_creation(db_session: Session):
    """Verifies SourceDocument model attributes and relationships in DB."""
    faculty = _create_test_faculty(db_session, "doc.model@dit.edu", "Dr. Model Tester")
    course = _create_test_course(db_session, faculty.id, "CS101", "Intro CS")

    doc = SourceDocument(
        faculty_id=faculty.id,
        course_id=course.id,
        file_name="Syllabus.pdf",
        stored_file_name="safe_uuid.pdf",
        file_type="pdf",
        mime_type="application/pdf",
        file_size=1024,
        storage_key="faculty/123/documents/safe_uuid.pdf",
        checksum_sha256="abc123sha256hash",
        purpose="course_syllabus",
        description="Course syllabus document",
        status="active",
    )
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)

    assert doc.id is not None
    assert doc.faculty_id == faculty.id
    assert doc.course_id == course.id
    assert doc.file_name == "Syllabus.pdf"
    assert doc.purpose == "course_syllabus"
    assert doc.status == "active"
    assert doc.created_at is not None
    assert doc.updated_at is not None
    assert doc.uploaded_at == doc.created_at

    # Relationship verification
    assert doc.faculty.id == faculty.id
    assert doc.course.id == course.id
    assert doc in faculty.source_documents
    assert doc in course.source_documents


def test_optional_course_association_and_set_null_behavior(db_session: Session):
    """Verifies course_id is optional and when a course is deleted, document remains owned by faculty with course_id set to null."""
    faculty = _create_test_faculty(db_session, "doc.optional@dit.edu", "Dr. SetNull Tester")
    course = _create_test_course(db_session, faculty.id, "CS102", "Data Structures")

    # Document with course
    doc = SourceDocument(
        faculty_id=faculty.id,
        course_id=course.id,
        file_name="Notes.pdf",
        stored_file_name="notes_uuid.pdf",
        file_type="pdf",
        mime_type="application/pdf",
        file_size=2048,
        storage_key="faculty/123/documents/notes_uuid.pdf",
        checksum_sha256="hash456",
        purpose="faculty_notes",
        status="active",
    )
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)
    assert doc.course_id == course.id

    # Deleting course must not delete document
    db_session.delete(course)
    db_session.commit()

    db_session.refresh(doc)
    assert doc.course_id is None  # ON DELETE SET NULL behavior
    assert doc.faculty_id == faculty.id


def test_valid_pdf_upload(client: TestClient, db_session: Session):
    """Authenticated faculty can upload a valid PDF document with metadata."""
    faculty = _create_test_faculty(db_session, "uploader@dit.edu", "Prof. Uploader")
    token = create_access_token(subject=str(faculty.id))
    course = _create_test_course(db_session, faculty.id, "CS201", "Operating Systems")

    files = {
        "file": ("Operating_Systems_Syllabus.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf"),
    }
    data = {
        "courseId": str(course.id),
        "purpose": "course_syllabus",
        "description": "Operating Systems Syllabus for 2026",
    }

    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
        data=data,
    )
    assert resp.status_code == 201
    res = resp.json()
    assert res["fileName"] == "Operating_Systems_Syllabus.pdf"
    assert res["fileType"] == "pdf"
    assert res["mimeType"] == "application/pdf"
    assert res["fileSize"] == len(VALID_PDF_BYTES)
    assert res["purpose"] == "course_syllabus"
    assert res["description"] == "Operating Systems Syllabus for 2026"
    assert res["facultyId"] == str(faculty.id)
    assert res["courseId"] == str(course.id)
    assert res["status"] == "active"
    assert len(res["checksumSha256"]) == 64


def test_invalid_extension_rejected(client: TestClient, db_session: Session):
    """Rejects file with non-pdf extension with 415."""
    faculty = _create_test_faculty(db_session, "ext.reject@dit.edu", "Prof. Extension")
    token = create_access_token(subject=str(faculty.id))

    files = {
        "file": ("notes.docx", io.BytesIO(VALID_PDF_BYTES), "application/pdf"),
    }
    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
    )
    assert resp.status_code == 415
    assert "Only PDF files" in resp.json().get("message", "")


def test_invalid_magic_bytes_rejected(client: TestClient, db_session: Session):
    """Rejects file named .pdf but containing non-PDF bytes (e.g. plain text or executable) with 422."""
    faculty = _create_test_faculty(db_session, "fake.pdf@dit.edu", "Prof. Validator")
    token = create_access_token(subject=str(faculty.id))

    fake_bytes = b"Hello, this is not a real PDF file! Just plain text pretending to be PDF."
    files = {
        "file": ("malicious.pdf", io.BytesIO(fake_bytes), "application/pdf"),
    }
    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
    )
    assert resp.status_code == 422
    assert "magic bytes" in resp.json().get("message", "")


def test_oversized_pdf_rejected(client: TestClient, db_session: Session, monkeypatch):
    """Rejects file exceeding configured size limit with 413."""
    faculty = _create_test_faculty(db_session, "oversize@dit.edu", "Prof. Oversize")
    token = create_access_token(subject=str(faculty.id))

    # Temporarily set max size to 1 MB in settings
    from app.core.config import settings
    monkeypatch.setattr(settings, "MAX_SOURCE_DOCUMENT_SIZE_MB", 1)

    big_content = b"%PDF-" + (b"0" * (1024 * 1024 + 100))
    files = {
        "file": ("giant.pdf", io.BytesIO(big_content), "application/pdf"),
    }
    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
    )
    assert resp.status_code == 413
    assert "exceeds maximum allowed size" in resp.json().get("message", "")


def test_cross_faculty_course_association_rejected(client: TestClient, db_session: Session):
    """Faculty A cannot associate their uploaded document with Faculty B's course (returns 404)."""
    faculty_a = _create_test_faculty(db_session, "faculty_a@dit.edu", "Prof. A")
    faculty_b = _create_test_faculty(db_session, "faculty_b@dit.edu", "Prof. B")

    course_b = _create_test_course(db_session, faculty_b.id, "CS401", "Cloud Computing")

    token_a = create_access_token(subject=str(faculty_a.id))

    files = {
        "file": ("doc_a.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf"),
    }
    data = {
        "courseId": str(course_b.id),
        "purpose": "reference_material",
    }

    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token_a}"},
        files=files,
        data=data,
    )
    assert resp.status_code == 404
    assert "Course not found or does not belong to authenticated faculty" in resp.json().get("message", "")


def test_cross_faculty_document_isolation(client: TestClient, db_session: Session):
    """
    Complete isolation check:
    Faculty A uploads document.
    Faculty B CANNOT:
    - retrieve metadata (404)
    - download PDF (404)
    - update metadata (404)
    - replace PDF (404)
    - delete document (404)
    """
    faculty_a = _create_test_faculty(db_session, "iso_a@dit.edu", "Faculty A")
    faculty_b = _create_test_faculty(db_session, "iso_b@dit.edu", "Faculty B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    # Faculty A uploads
    files = {"file": ("Classified_A.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token_a}"},
        files=files,
        data={"purpose": "faculty_notes"},
    )
    assert resp.status_code == 201
    doc_id = resp.json()["id"]

    # Faculty B tries to get metadata -> 404
    resp_get = client.get(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_get.status_code == 404

    # Faculty B tries to download -> 404
    resp_dl = client.get(
        f"/api/v1/source-documents/{doc_id}/download",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_dl.status_code == 404

    # Faculty B tries to patch metadata -> 404
    resp_patch = client.patch(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"purpose": "malicious"},
    )
    assert resp_patch.status_code == 404

    # Faculty B tries to replace file -> 404
    resp_replace = client.put(
        f"/api/v1/source-documents/{doc_id}/file",
        headers={"Authorization": f"Bearer {token_b}"},
        files={"file": ("hacked.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")},
    )
    assert resp_replace.status_code == 404

    # Faculty B tries to delete -> 404
    resp_del = client.delete(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_del.status_code == 404

    # Faculty B lists documents -> does not include doc_id
    resp_list = client.get(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_list.status_code == 200
    b_ids = [d["id"] for d in resp_list.json()["items"]]
    assert doc_id not in b_ids


def test_complete_crud_and_replace_lifecycle(client: TestClient, db_session: Session):
    """
    Test full document lifecycle:
    Upload -> List -> Get -> Download -> Patch -> Replace File -> Download New -> Delete -> Verify 404
    """
    faculty = _create_test_faculty(db_session, "lifecycle@dit.edu", "Prof. Lifecycle")
    token = create_access_token(subject=str(faculty.id))
    course = _create_test_course(db_session, faculty.id, "CS501", "Compiler Design")

    # 1. Upload
    files = {"file": ("Compiler_Unit1.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    upload_resp = client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
        data={"courseId": str(course.id), "purpose": "course_syllabus"},
    )
    assert upload_resp.status_code == 201
    doc = upload_resp.json()
    doc_id = doc["id"]
    initial_checksum = doc["checksumSha256"]

    # 2. List
    list_resp = client.get(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] >= 1
    assert any(d["id"] == doc_id for d in list_resp.json()["items"])

    # 3. Get Single
    get_resp = client.get(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == doc_id

    # 4. Download
    dl_resp = client.get(
        f"/api/v1/source-documents/{doc_id}/download",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert dl_resp.status_code == 200
    assert dl_resp.headers["content-type"] == "application/pdf"
    assert dl_resp.content == VALID_PDF_BYTES

    # 5. Patch Metadata
    patch_resp = client.patch(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token}"},
        json={"purpose": "faculty_notes", "description": "Updated lecture notes for compilers"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["purpose"] == "faculty_notes"
    assert patch_resp.json()["description"] == "Updated lecture notes for compilers"

    # 6. Replace PDF File
    replacement_content = b"%PDF-1.5\n%Updated replacement content for compilers\n%%EOF"
    replace_resp = client.put(
        f"/api/v1/source-documents/{doc_id}/file",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("Compiler_Unit1_v2.pdf", io.BytesIO(replacement_content), "application/pdf")},
    )
    assert replace_resp.status_code == 200
    new_doc = replace_resp.json()
    assert new_doc["id"] == doc_id  # Preserves document ID
    assert new_doc["fileName"] == "Compiler_Unit1_v2.pdf"
    assert new_doc["checksumSha256"] != initial_checksum
    assert new_doc["fileSize"] == len(replacement_content)

    # 7. Download replacement
    dl_v2 = client.get(
        f"/api/v1/source-documents/{doc_id}/download",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert dl_v2.status_code == 200
    assert dl_v2.content == replacement_content

    # 8. Delete
    del_resp = client.delete(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert del_resp.status_code == 200

    # 9. Verify unavailable
    assert client.get(
        f"/api/v1/source-documents/{doc_id}",
        headers={"Authorization": f"Bearer {token}"},
    ).status_code == 404

    assert client.get(
        f"/api/v1/source-documents/{doc_id}/download",
        headers={"Authorization": f"Bearer {token}"},
    ).status_code == 404


def test_course_filtering_and_search(client: TestClient, db_session: Session):
    """Verifies listing filters by course_id and search term."""
    faculty = _create_test_faculty(db_session, "filters@dit.edu", "Prof. Filters")
    token = create_access_token(subject=str(faculty.id))

    course_a = _create_test_course(db_session, faculty.id, "PHY101", "Engineering Physics")
    course_b = _create_test_course(db_session, faculty.id, "CHM101", "Engineering Chemistry")

    # Document for Course A
    client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("Quantum_Mechanics.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")},
        data={"courseId": str(course_a.id), "purpose": "course_syllabus", "description": "Schrodinger wave equations"},
    )

    # Document for Course B
    client.post(
        "/api/v1/source-documents",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("Organic_Synthesis.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")},
        data={"courseId": str(course_b.id), "purpose": "reference_material", "description": "Polymer reaction kinetics"},
    )

    # Filter Course A
    resp_a = client.get(
        f"/api/v1/source-documents?courseId={course_a.id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_a.status_code == 200
    items_a = resp_a.json()["items"]
    assert len(items_a) == 1
    assert items_a[0]["fileName"] == "Quantum_Mechanics.pdf"

    # Search for "kinetics"
    resp_search = client.get(
        "/api/v1/source-documents?search=kinetics",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_search.status_code == 200
    items_s = resp_search.json()["items"]
    assert len(items_s) == 1
    assert items_s[0]["fileName"] == "Organic_Synthesis.pdf"
