import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.services.course_service import course_service
from app.schemas.course import CourseCreateRequest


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


def test_authenticated_course_creation(client: TestClient, db_session: Session):
    """1. Authenticated faculty can create a new course."""
    faculty = _create_test_faculty(db_session, "course.create@dit.edu", "Prof. Creator")
    token = create_access_token(subject=str(faculty.id))

    payload = {
        "courseCode": "CS301",
        "title": "Data Structures & Algorithms",
        "department": "Computer Science & Engineering",
        "program": "B.Tech Computer Science",
        "semester": 5,
        "academicYear": "2025-2026",
        "credits": 4,
        "description": "Fundamental algorithms and abstract data types.",
        "syllabus": "Unit 1: Stacks and Queues. Unit 2: Trees and Graphs.",
    }

    resp = client.post(
        "/api/v1/courses",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["courseCode"] == "CS301"
    assert data["title"] == "Data Structures & Algorithms"
    assert data["department"] == "Computer Science & Engineering"
    assert data["facultyId"] == str(faculty.id)
    assert data["credits"] == 4
    assert data["status"] == "active"
    assert "units" in data
    assert "courseOutcomes" in data
    assert "createdAt" in data


def test_unauthenticated_course_creation_rejected(client: TestClient):
    """2. Unauthenticated course creation request returns 401."""
    resp = client.post(
        "/api/v1/courses",
        json={"courseCode": "CS101", "title": "Intro to CS", "department": "CS"},
    )
    assert resp.status_code == 401


def test_course_validation(client: TestClient, db_session: Session):
    """3. Course creation validates required fields and value bounds."""
    faculty = _create_test_faculty(db_session, "course.val@dit.edu", "Prof. Validator")
    token = create_access_token(subject=str(faculty.id))

    # Missing courseCode
    resp1 = client.post(
        "/api/v1/courses",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Missing Code", "department": "CS"},
    )
    assert resp1.status_code == 422

    # Empty whitespace title
    resp2 = client.post(
        "/api/v1/courses",
        headers={"Authorization": f"Bearer {token}"},
        json={"courseCode": "CS999", "title": "   ", "department": "CS"},
    )
    assert resp2.status_code == 422

    # Negative credits
    resp3 = client.post(
        "/api/v1/courses",
        headers={"Authorization": f"Bearer {token}"},
        json={"courseCode": "CS999", "title": "Valid Title", "department": "CS", "credits": -1},
    )
    assert resp3.status_code == 422


def test_course_code_duplicate_rejected_for_same_faculty(client: TestClient, db_session: Session):
    """Course code duplicate for the same faculty returns 400."""
    faculty = _create_test_faculty(db_session, "course.dup@dit.edu", "Prof. Duplicate")
    token = create_access_token(subject=str(faculty.id))

    payload = {
        "courseCode": "CS201",
        "title": "Object-Oriented Programming",
        "department": "Computer Science",
    }

    resp1 = client.post("/api/v1/courses", headers={"Authorization": f"Bearer {token}"}, json=payload)
    assert resp1.status_code == 201

    # Attempt second course with same code
    resp2 = client.post("/api/v1/courses", headers={"Authorization": f"Bearer {token}"}, json=payload)
    assert resp2.status_code == 400
    assert "already exists in your curriculum" in resp2.json()["message"]


def test_different_faculties_can_use_same_course_code(client: TestClient, db_session: Session):
    """Different faculties can independently create courses with the same course code."""
    faculty_a = _create_test_faculty(db_session, "faculty.a.code@dit.edu", "Faculty A")
    faculty_b = _create_test_faculty(db_session, "faculty.b.code@dit.edu", "Faculty B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    payload = {"courseCode": "COMMON101", "title": "Common Course", "department": "General"}

    resp_a = client.post("/api/v1/courses", headers={"Authorization": f"Bearer {token_a}"}, json=payload)
    assert resp_a.status_code == 201

    resp_b = client.post("/api/v1/courses", headers={"Authorization": f"Bearer {token_b}"}, json=payload)
    assert resp_b.status_code == 201
    assert resp_a.json()["id"] != resp_b.json()["id"]


def test_course_listing_and_counts(client: TestClient, db_session: Session):
    """4. Course listing returns paginated items with active and archived counts."""
    faculty = _create_test_faculty(db_session, "course.list@dit.edu", "Prof. Lister")
    token = create_access_token(subject=str(faculty.id))

    # Create 2 active, 1 archived
    c1 = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="CS101", title="Intro CS", department="CS", status="active"),
    )
    c2 = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="CS102", title="Intermediate CS", department="CS", status="active"),
    )
    c3 = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="CS103", title="Advanced CS", department="CS", status="archived"),
    )

    resp = client.get("/api/v1/courses", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 3
    assert data["activeCount"] == 2
    assert data["archivedCount"] == 1
    assert len(data["items"]) == 3


def test_course_search_and_filters(client: TestClient, db_session: Session):
    """11 & 12. Search and status filters work as expected."""
    faculty = _create_test_faculty(db_session, "course.search@dit.edu", "Prof. Searcher")
    token = create_access_token(subject=str(faculty.id))

    course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="AI401", title="Machine Learning", department="Artificial Intelligence", semester="7"),
    )
    course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="DB201", title="Database Systems", department="Computer Science", semester="3"),
    )

    # Search for "Machine"
    resp_search = client.get("/api/v1/courses?search=Machine", headers={"Authorization": f"Bearer {token}"})
    assert resp_search.status_code == 200
    assert resp_search.json()["total"] == 1
    assert resp_search.json()["items"][0]["courseCode"] == "AI401"

    # Search for "DB"
    resp_code = client.get("/api/v1/courses?search=db", headers={"Authorization": f"Bearer {token}"})
    assert resp_code.status_code == 200
    assert resp_code.json()["total"] == 1
    assert resp_code.json()["items"][0]["courseCode"] == "DB201"

    # Filter by semester
    resp_sem = client.get("/api/v1/courses?semester=7", headers={"Authorization": f"Bearer {token}"})
    assert resp_sem.status_code == 200
    assert resp_sem.json()["total"] == 1
    assert resp_sem.json()["items"][0]["courseCode"] == "AI401"


def test_course_detail(client: TestClient, db_session: Session):
    """5. Course detail endpoint retrieves single course."""
    faculty = _create_test_faculty(db_session, "course.detail@dit.edu", "Prof. Detail")
    token = create_access_token(subject=str(faculty.id))

    course = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="NET301", title="Computer Networks", department="IT", credits=4),
    )

    resp = client.get(f"/api/v1/courses/{course.id}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(course.id)
    assert data["courseCode"] == "NET301"
    assert data["credits"] == 4


def test_course_update(client: TestClient, db_session: Session):
    """6. Course update modifies allowed fields and validates course code changes."""
    faculty = _create_test_faculty(db_session, "course.update@dit.edu", "Prof. Updater")
    token = create_access_token(subject=str(faculty.id))

    course = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="OS301", title="Operating Systems", department="CS"),
    )

    update_payload = {
        "title": "Operating Systems & System Programming",
        "credits": 5,
        "description": "Comprehensive OS concepts.",
    }

    resp = client.put(
        f"/api/v1/courses/{course.id}",
        headers={"Authorization": f"Bearer {token}"},
        json=update_payload,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Operating Systems & System Programming"
    assert data["credits"] == 5
    assert data["description"] == "Comprehensive OS concepts."


def test_course_archive_and_restore(client: TestClient, db_session: Session):
    """7 & 8. Course archive and restore lifecycle."""
    faculty = _create_test_faculty(db_session, "course.archive@dit.edu", "Prof. Archiver")
    token = create_access_token(subject=str(faculty.id))

    course = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="WEB201", title="Web Engineering", department="IT"),
    )
    assert course.status == "active"

    # Archive
    resp_archive = client.patch(
        f"/api/v1/courses/{course.id}/archive",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_archive.status_code == 200
    assert resp_archive.json()["status"] == "archived"

    # Restore
    resp_restore = client.patch(
        f"/api/v1/courses/{course.id}/restore",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_restore.status_code == 200
    assert resp_restore.json()["status"] == "active"


def test_course_duplication(client: TestClient, db_session: Session):
    """9, 18, 19, 20. Course duplication creates a fresh clone and leaves original intact."""
    faculty = _create_test_faculty(db_session, "course.clone@dit.edu", "Prof. Cloner")
    token = create_access_token(subject=str(faculty.id))

    original = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(
            courseCode="ENG101",
            title="Software Engineering",
            department="Computer Science",
            credits=4,
            description="Agile and engineering practices.",
            syllabus="Unit 1: SDLC. Unit 2: Agile.",
        ),
    )

    resp = client.post(
        f"/api/v1/courses/{original.id}/duplicate",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201
    dup_data = resp.json()

    # Duplicate must have a new ID
    assert dup_data["id"] != str(original.id)
    assert dup_data["courseCode"] == "ENG101-COPY"
    assert dup_data["title"] == "Software Engineering (Copy)"
    assert dup_data["status"] == "active"
    assert dup_data["credits"] == 4

    # Original remains untouched
    db_session.expire_all()
    orig_reloaded = db_session.get(Course, original.id)
    assert orig_reloaded.course_code == "ENG101"
    assert orig_reloaded.title == "Software Engineering"

    # Duplicating again creates ENG101-COPY2
    resp2 = client.post(
        f"/api/v1/courses/{original.id}/duplicate",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp2.status_code == 201
    assert resp2.json()["courseCode"] == "ENG101-COPY2"


def test_course_deletion(client: TestClient, db_session: Session):
    """10. Course deletion deletes the course record."""
    faculty = _create_test_faculty(db_session, "course.delete@dit.edu", "Prof. Deleter")
    token = create_access_token(subject=str(faculty.id))

    course = course_service.create_course(
        db_session,
        faculty.id,
        CourseCreateRequest(courseCode="DEL101", title="To Be Deleted", department="CS"),
    )

    resp = client.delete(
        f"/api/v1/courses/{course.id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True

    # Detail must now return 404
    resp_get = client.get(f"/api/v1/courses/{course.id}", headers={"Authorization": f"Bearer {token}"})
    assert resp_get.status_code == 404


def test_cross_user_course_access_rejected(client: TestClient, db_session: Session):
    """13, 14, 15, 16, 17. Strict ownership isolation: Faculty A cannot access, mutate, or delete Faculty B's course."""
    faculty_a = _create_test_faculty(db_session, "prof.a@dit.edu", "Faculty A")
    faculty_b = _create_test_faculty(db_session, "prof.b@dit.edu", "Faculty B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    course_b = course_service.create_course(
        db_session,
        faculty_b.id,
        CourseCreateRequest(courseCode="PRIVATE500", title="Confidential B", department="Research"),
    )

    # 13. Faculty A cannot read Faculty B's course
    assert client.get(f"/api/v1/courses/{course_b.id}", headers={"Authorization": f"Bearer {token_a}"}).status_code == 404

    # 14. Faculty A cannot update Faculty B's course
    assert client.put(
        f"/api/v1/courses/{course_b.id}",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"title": "Hacked Title"},
    ).status_code == 404

    # 15. Faculty A cannot archive Faculty B's course
    assert client.patch(
        f"/api/v1/courses/{course_b.id}/archive",
        headers={"Authorization": f"Bearer {token_a}"},
    ).status_code == 404

    # 16. Faculty A cannot duplicate Faculty B's course
    assert client.post(
        f"/api/v1/courses/{course_b.id}/duplicate",
        headers={"Authorization": f"Bearer {token_a}"},
    ).status_code == 404

    # 17. Faculty A cannot delete Faculty B's course
    assert client.delete(
        f"/api/v1/courses/{course_b.id}",
        headers={"Authorization": f"Bearer {token_a}"},
    ).status_code == 404

    # Faculty A's course list does not include B's course
    list_a = client.get("/api/v1/courses", headers={"Authorization": f"Bearer {token_a}"}).json()
    assert list_a["total"] == 0

    # Verify B's course is still completely intact in database
    db_session.expire_all()
    b_course = db_session.get(Course, course_b.id)
    assert b_course.title == "Confidential B"
    assert b_course.faculty_id == faculty_b.id


def test_ownership_cannot_be_overridden_in_request(client: TestClient, db_session: Session):
    """18. Client cannot pass another facultyId to reassign ownership."""
    faculty_a = _create_test_faculty(db_session, "course.owner.a@dit.edu", "Owner A")
    faculty_b = _create_test_faculty(db_session, "course.owner.b@dit.edu", "Owner B")

    token_a = create_access_token(subject=str(faculty_a.id))

    resp = client.post(
        "/api/v1/courses",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "courseCode": "OWN101",
            "title": "Ownership Test",
            "department": "Security",
            "facultyId": str(faculty_b.id),
            "faculty_id": str(faculty_b.id),
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    # Must be owned by Faculty A, not B
    assert data["facultyId"] == str(faculty_a.id)

    db_session.expire_all()
    created = db_session.get(Course, uuid.UUID(data["id"]))
    assert created.faculty_id == faculty_a.id
