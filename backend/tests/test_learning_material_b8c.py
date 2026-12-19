"""
B8-C Focused Learning Material Schema, API, Persistence, and Four-Content-Type Compatibility Tests
Covers:
1. valid learning material persists
2. empty title rejected
3. empty materialType rejected
4. empty content rejected
5. invalid learningObjectives rejected
6. invalid estimatedMinutes rejected
7. invalid content_type/payload combination rejected
8. valid learning material update
9. invalid learning material update rejected without corrupting existing data
10. JSONB persistence/retrieval
11. faculty ownership isolation

Final B8 compatibility test:
12. valid MCQ still accepted
13. valid Assessment still accepted
14. valid Activity still accepted
15. valid Learning Material accepted
"""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.models.content import Content


def _setup_faculty_and_course(db: Session, prefix: str):
    fac = Faculty(
        id=uuid.uuid4(),
        full_name=f"Prof. {prefix}",
        institutional_email=f"{prefix.lower().replace(' ', '_')}@institution.edu",
        institution_id="inst-b8c",
        password_hash=hash_password("Pass@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(fac)
    db.commit()
    db.refresh(fac)

    course = Course(
        id=uuid.uuid4(),
        faculty_id=fac.id,
        course_code=f"LM-{uuid.uuid4().hex[:4].upper()}",
        title="Operating Systems & Systems Programming",
        department="Computer Science",
        status="active",
    )
    db.add(course)
    db.commit()
    db.refresh(course)

    token = create_access_token(subject=str(fac.id))
    headers = {"Authorization": f"Bearer {token}"}
    return fac, course, headers


# =====================================================================
# Learning Material Focused Tests (1 - 11)
# =====================================================================

def test_1_valid_learning_material_persists(client: TestClient, db_session: Session):
    """1. Valid learning material persists with title, materialType, content, learningObjectives, estimatedMinutes."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "LM Valid")

    payload = {
        "courseId": str(course.id),
        "title": "Virtual Memory and Paging Notes",
        "contentType": "learning_material",
        "difficulty": "medium",
        "bloomLevel": "Understand",
        "content": {
            "title": "Introduction to Paging and Page Tables",
            "description": "Comprehensive reference guide for memory management unit operations.",
            "materialType": "lecture_notes",
            "content": "# Virtual Memory\n\nPaging allows physical address space to be non-contiguous...",
            "learningObjectives": [
                "Understand page tables, TLB hits, and page faults",
                "Calculate effective memory access times"
            ],
            "estimatedMinutes": 35
        }
    }

    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["contentType"] == "learning_material"
    assert data["content"]["materialType"] == "lecture_notes"
    assert data["content"]["estimatedMinutes"] == 35
    assert len(data["content"]["learningObjectives"]) == 2


def test_2_empty_title_rejected(client: TestClient, db_session: Session):
    """2. Empty title rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Blank Title")

    payload = {
        "courseId": str(course.id),
        "title": "Bad LM Title",
        "contentType": "learning_material",
        "content": {
            "title": "   ",
            "materialType": "summary",
            "content": "Valid body text"
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_3_empty_material_type_rejected(client: TestClient, db_session: Session):
    """3. Empty materialType rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Blank Type")

    payload = {
        "courseId": str(course.id),
        "title": "Bad LM Material Type",
        "contentType": "learning_material",
        "content": {
            "title": "Valid Title",
            "materialType": "   ",
            "content": "Valid body text"
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_4_empty_content_rejected(client: TestClient, db_session: Session):
    """4. Empty content body rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Blank Content")

    payload = {
        "courseId": str(course.id),
        "title": "Bad LM Content Text",
        "contentType": "learning_material",
        "content": {
            "title": "Valid Title",
            "materialType": "guide",
            "content": "    "
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_5_invalid_learning_objectives_rejected(client: TestClient, db_session: Session):
    """5. Invalid learningObjectives (not a list or contains empty string) rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Bad Objectives")

    payload = {
        "courseId": str(course.id),
        "title": "Bad LM Objectives",
        "contentType": "learning_material",
        "content": {
            "title": "Valid Title",
            "materialType": "guide",
            "content": "Valid body text",
            "learningObjectives": ["Valid", "   "]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_6_invalid_estimated_minutes_rejected(client: TestClient, db_session: Session):
    """6. Invalid estimatedMinutes (<= 0) rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Bad Minutes")

    payload = {
        "courseId": str(course.id),
        "title": "Bad LM Minutes",
        "contentType": "learning_material",
        "content": {
            "title": "Valid Title",
            "materialType": "guide",
            "content": "Valid body text",
            "estimatedMinutes": 0
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_7_invalid_content_type_payload_combination_rejected(client: TestClient, db_session: Session):
    """7. Invalid content_type/payload combination rejected with 422."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Mismatched LM")

    # Providing MCQ payload when contentType is learning_material
    payload = {
        "courseId": str(course.id),
        "title": "Mismatched LM Payload",
        "contentType": "learning_material",
        "content": {
            "question": "What is 2+2?",
            "options": [{"id": "1", "text": "4"}, {"id": "2", "text": "5"}],
            "correctOptionId": "1",
            "marks": 1
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_8_valid_learning_material_update(client: TestClient, db_session: Session):
    """8. Valid learning material update modifies record successfully."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "LM Update")

    initial = {
        "courseId": str(course.id),
        "title": "Process Scheduling Guide",
        "contentType": "learning_material",
        "content": {
            "title": "Process Scheduling Primer",
            "materialType": "guide",
            "content": "Initial notes on Round Robin and CFS.",
            "estimatedMinutes": 20
        }
    }
    create_res = client.post("/api/v1/contents", json=initial, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    update_payload = {
        "content": {
            "title": "Process Scheduling Primer - Expanded",
            "materialType": "handbook",
            "content": "Expanded guide with multithreading synchronization patterns.",
            "learningObjectives": ["Explain priority inversion and deadlock prevention"],
            "estimatedMinutes": 45
        }
    }
    patch_res = client.patch(f"/api/v1/contents/{cid}", json=update_payload, headers=headers)
    assert patch_res.status_code == 200
    assert patch_res.json()["content"]["materialType"] == "handbook"
    assert patch_res.json()["content"]["estimatedMinutes"] == 45


def test_9_invalid_learning_material_update_rejected(client: TestClient, db_session: Session):
    """9. Invalid learning material update rejected without corrupting existing record."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "LM Bad Update")

    initial = {
        "courseId": str(course.id),
        "title": "Stable Reading Guide",
        "contentType": "learning_material",
        "content": {
            "title": "Stable Reading Guide",
            "materialType": "summary",
            "content": "Original intact content.",
            "estimatedMinutes": 15
        }
    }
    create_res = client.post("/api/v1/contents", json=initial, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    # Attempting bad update with empty content
    bad_patch = client.patch(
        f"/api/v1/contents/{cid}",
        json={"content": {"title": "Updated", "materialType": "summary", "content": "  "}},
        headers=headers,
    )
    assert bad_patch.status_code == 422

    # Original content preserved intact
    get_res = client.get(f"/api/v1/contents/{cid}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["content"]["content"] == "Original intact content."


def test_10_jsonb_persistence_retrieval(client: TestClient, db_session: Session):
    """10. JSONB persistence and retrieval preserves deep fields."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "LM JSONB")

    lm_data = {
        "title": "Thread Synchronization and Mutexes",
        "description": "Concurrency primitives overview.",
        "materialType": "reference_sheet",
        "content": "A mutex enforces mutual exclusion for critical sections.",
        "learningObjectives": ["Describe mutex locking", "Avoid deadlocks using lock hierarchies"],
        "estimatedMinutes": 30
    }
    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Mutex Sheet", "contentType": "learning_material", "content": lm_data},
        headers=headers,
    )
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    get_res = client.get(f"/api/v1/contents/{cid}", headers=headers)
    assert get_res.status_code == 200
    retrieved = get_res.json()["content"]
    assert retrieved["title"] == lm_data["title"]
    assert retrieved["materialType"] == "reference_sheet"
    assert retrieved["learningObjectives"] == lm_data["learningObjectives"]


def test_11_faculty_ownership_isolation(client: TestClient, db_session: Session):
    """11. Faculty ownership isolation strictly enforced for learning materials."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A LM")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B LM")

    res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course_a.id),
            "title": "Faculty A Material",
            "contentType": "learning_material",
            "content": {"title": "Private Notes", "materialType": "notes", "content": "Restricted"},
        },
        headers=headers_a,
    )
    assert res.status_code == 201
    cid = res.json()["id"]

    # Faculty B access attempt fails with 404
    assert client.get(f"/api/v1/contents/{cid}", headers=headers_b).status_code == 404
    assert client.patch(f"/api/v1/contents/{cid}", json={"title": "Hack"}, headers=headers_b).status_code == 404


# =====================================================================
# Final B8 Compatibility Tests: All 4 Content Types (12 - 15)
# =====================================================================

def test_12_valid_mcq_still_accepted(client: TestClient, db_session: Session):
    """12. Valid MCQ still accepted after B8-C additions."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "B8 Final MCQ")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Final MCQ Check",
        "contentType": "mcq",
        "content": {
            "question": "Which scheduling algorithm is non-preemptive?",
            "options": [
                {"id": "o1", "text": "First-Come First-Served"},
                {"id": "o2", "text": "Round Robin"},
                {"id": "o3", "text": "Multi-Level Feedback Queue"}
            ],
            "correctOptionId": "o1",
            "explanation": "FCFS runs each process to completion or I/O burst without preemption.",
            "marks": 2
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "mcq"


def test_13_valid_assessment_still_accepted(client: TestClient, db_session: Session):
    """13. Valid Assessment still accepted after B8-C additions."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "B8 Final Assessment")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Final Assessment Check",
        "contentType": "assessment",
        "content": {
            "title": "Operating Systems Quiz",
            "totalMarks": 30,
            "durationMinutes": 45,
            "questions": [
                {"id": "q1", "question": "Explain thrashing in virtual memory.", "marks": 30, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "assessment"


def test_14_valid_activity_still_accepted(client: TestClient, db_session: Session):
    """14. Valid Activity still accepted after B8-C additions."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "B8 Final Activity")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Final Activity Check",
        "contentType": "activity",
        "content": {
            "title": "Semaphore Simulation Lab",
            "activityType": "simulation",
            "estimatedMinutes": 40,
            "steps": ["Step 1: Run producer-consumer simulator", "Step 2: Observe buffer counts"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "activity"


def test_15_valid_learning_material_accepted(client: TestClient, db_session: Session):
    """15. Valid Learning Material accepted in final compatibility suite."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "B8 Final LM")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Final Learning Material Check",
        "contentType": "learning_material",
        "content": {
            "title": "File System Implementation Summary",
            "materialType": "summary",
            "content": "Inodes contain metadata and block pointers for Unix files.",
            "learningObjectives": ["Describe inode structures and directory entries"],
            "estimatedMinutes": 25
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "learning_material"
