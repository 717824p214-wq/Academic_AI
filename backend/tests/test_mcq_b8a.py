"""
B8-A Focused MCQ Schema, API, and Persistence Tests
Covers:
1. valid MCQ creation
2. invalid question
3. fewer than 2 options
4. duplicate option IDs
5. invalid correctOptionId
6. non-positive marks
7. invalid MCQ content_type/payload combination
8. valid MCQ update
9. invalid MCQ update
10. JSONB persistence and retrieval
"""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text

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
        institution_id="inst-mcq-test",
        password_hash=hash_password("SecurePass@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(fac)
    db.commit()
    db.refresh(fac)

    course = Course(
        id=uuid.uuid4(),
        faculty_id=fac.id,
        course_code=f"MCQ-{uuid.uuid4().hex[:4].upper()}",
        title="Algorithms and Data Structures",
        department="Computer Science",
        status="active",
    )
    db.add(course)
    db.commit()
    db.refresh(course)

    token = create_access_token(subject=str(fac.id))
    headers = {"Authorization": f"Bearer {token}"}
    return fac, course, headers


def test_1_valid_mcq_creation(client: TestClient, db_session: Session):
    """
    1. Valid MCQ Creation:
    Verifies that POST /api/v1/contents creates a valid MCQ with structured content_data,
    persisting question, options, correctOptionId, explanation, and marks.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Valid MCQ")

    payload = {
        "courseId": str(course.id),
        "title": "Stack Principles Quiz",
        "contentType": "mcq",
        "bloomLevel": "Understand",
        "difficulty": "medium",
        "content": {
            "question": "Which data structure follows the Last-In-First-Out (LIFO) principle?",
            "options": [
                {"id": "opt-1", "text": "Queue"},
                {"id": "opt-2", "text": "Stack"},
                {"id": "opt-3", "text": "Linked List"},
                {"id": "opt-4", "text": "Binary Heap"}
            ],
            "correctOptionId": "opt-2",
            "explanation": "A stack allows insertion and deletion from only one end, adhering to LIFO.",
            "marks": 2
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    data = response.json()

    assert data["id"] is not None
    assert data["contentType"] == "mcq"
    assert data["bloomLevel"] == "Understand"
    assert data["content"]["question"] == "Which data structure follows the Last-In-First-Out (LIFO) principle?"
    assert len(data["content"]["options"]) == 4
    assert data["content"]["correctOptionId"] == "opt-2"
    assert data["content"]["marks"] == 2
    assert "LIFO" in data["content"]["explanation"]


def test_2_invalid_question(client: TestClient, db_session: Session):
    """
    2. Invalid Question:
    Verifies that an empty question string or whitespace-only string returns a 422 validation error.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Question")

    payload = {
        "courseId": str(course.id),
        "title": "Blank Question MCQ",
        "contentType": "mcq",
        "content": {
            "question": "    ",
            "options": [
                {"id": "opt-1", "text": "Option A"},
                {"id": "opt-2", "text": "Option B"}
            ],
            "correctOptionId": "opt-1",
            "marks": 1
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_3_fewer_than_2_options(client: TestClient, db_session: Session):
    """
    3. Fewer Than 2 Options:
    Verifies that an MCQ with fewer than 2 options is rejected with 422.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Single Option")

    payload = {
        "courseId": str(course.id),
        "title": "Single Option MCQ",
        "contentType": "mcq",
        "content": {
            "question": "Is this a valid multiple choice question?",
            "options": [
                {"id": "opt-1", "text": "Only one choice"}
            ],
            "correctOptionId": "opt-1",
            "marks": 1
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_4_duplicate_option_ids(client: TestClient, db_session: Session):
    """
    4. Duplicate Option IDs:
    Verifies that options with identical IDs are rejected with 422.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Duplicate IDs")

    payload = {
        "courseId": str(course.id),
        "title": "Duplicate Options MCQ",
        "contentType": "mcq",
        "content": {
            "question": "What is 2 + 2?",
            "options": [
                {"id": "same-id", "text": "4"},
                {"id": "same-id", "text": "5"}
            ],
            "correctOptionId": "same-id",
            "marks": 1
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_5_invalid_correct_option_id(client: TestClient, db_session: Session):
    """
    5. Invalid correctOptionId:
    Verifies that a correctOptionId that does not correspond to any option ID is rejected with 422.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Unmatched Correct ID")

    payload = {
        "courseId": str(course.id),
        "title": "Unmatched Answer Key MCQ",
        "contentType": "mcq",
        "content": {
            "question": "Which sort has O(n log n) worst-case time complexity?",
            "options": [
                {"id": "opt-1", "text": "Bubble Sort"},
                {"id": "opt-2", "text": "Merge Sort"}
            ],
            "correctOptionId": "opt-999-not-exist",
            "marks": 1
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_6_non_positive_marks(client: TestClient, db_session: Session):
    """
    6. Non-Positive Marks:
    Verifies that marks <= 0 (e.g. 0 or negative) are rejected with 422.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Zero Marks")

    payload = {
        "courseId": str(course.id),
        "title": "Zero Marks MCQ",
        "contentType": "mcq",
        "content": {
            "question": "What is a compiler?",
            "options": [
                {"id": "opt-1", "text": "A translator"},
                {"id": "opt-2", "text": "A hardware chip"}
            ],
            "correctOptionId": "opt-1",
            "marks": 0
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_7_invalid_mcq_content_type_payload_combination(client: TestClient, db_session: Session):
    """
    7. Invalid MCQ Content Type / Payload Combination:
    Verifies that specifying contentType 'mcq' with an incompatible or non-MCQ payload
    (e.g., rubric/activity/empty structure) is rejected with 422 rather than causing a database error.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Combo")

    payload = {
        "courseId": str(course.id),
        "title": "Mismatched Payload MCQ",
        "contentType": "mcq",
        "content": {
            "rubric": "Max 50 points",
            "deliverable": "Submit a 5-page report on distributed systems."
        }
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 422


def test_8_valid_mcq_update(client: TestClient, db_session: Session):
    """
    8. Valid MCQ Update:
    Verifies that PATCH /api/v1/contents/{content_id} successfully updates an MCQ
    with new valid MCQ content_data.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Update Valid")

    create_payload = {
        "courseId": str(course.id),
        "title": "Initial Quick Quiz",
        "contentType": "mcq",
        "content": {
            "question": "Initial question?",
            "options": [
                {"id": "opt-1", "text": "Choice 1"},
                {"id": "opt-2", "text": "Choice 2"}
            ],
            "correctOptionId": "opt-1",
            "marks": 1
        }
    }
    create_res = client.post("/api/v1/contents", json=create_payload, headers=headers)
    assert create_res.status_code == 201
    content_id = create_res.json()["id"]

    update_payload = {
        "title": "Updated Quick Quiz",
        "content": {
            "question": "Refined question with better wording?",
            "options": [
                {"id": "opt-1", "text": "Refined Choice 1"},
                {"id": "opt-2", "text": "Refined Choice 2"},
                {"id": "opt-3", "text": "New Choice 3"}
            ],
            "correctOptionId": "opt-3",
            "explanation": "Option 3 is correct because of the updated premise.",
            "marks": 4
        }
    }

    patch_res = client.patch(f"/api/v1/contents/{content_id}", json=update_payload, headers=headers)
    assert patch_res.status_code == 200, patch_res.text
    updated_data = patch_res.json()

    assert updated_data["title"] == "Updated Quick Quiz"
    assert updated_data["content"]["question"] == "Refined question with better wording?"
    assert len(updated_data["content"]["options"]) == 3
    assert updated_data["content"]["correctOptionId"] == "opt-3"
    assert updated_data["content"]["marks"] == 4


def test_9_invalid_mcq_update(client: TestClient, db_session: Session):
    """
    9. Invalid MCQ Update:
    Verifies that PATCH /api/v1/contents/{content_id} rejects invalid MCQ content_data
    (e.g., mismatched correctOptionId) with a 422 validation error instead of database or 500 error.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "Update Invalid")

    create_payload = {
        "courseId": str(course.id),
        "title": "Base MCQ",
        "contentType": "mcq",
        "content": {
            "question": "Base question?",
            "options": [
                {"id": "opt-1", "text": "A"},
                {"id": "opt-2", "text": "B"}
            ],
            "correctOptionId": "opt-1",
            "marks": 1
        }
    }
    create_res = client.post("/api/v1/contents", json=create_payload, headers=headers)
    assert create_res.status_code == 201
    content_id = create_res.json()["id"]

    invalid_patch = {
        "content": {
            "question": "Updated question?",
            "options": [
                {"id": "opt-1", "text": "A"},
                {"id": "opt-2", "text": "B"}
            ],
            "correctOptionId": "opt-999-invalid",
            "marks": 1
        }
    }

    patch_res = client.patch(f"/api/v1/contents/{content_id}", json=invalid_patch, headers=headers)
    assert patch_res.status_code == 422


def test_10_jsonb_persistence_and_retrieval(client: TestClient, db_session: Session):
    """
    10. JSONB Persistence and Retrieval:
    Verifies that the structured MCQ data stored in contents.content_data JSONB
    is persisted accurately in the database and retrieved through GET /api/v1/contents/{content_id}.
    """
    faculty, course, headers = _setup_faculty_and_course(db_session, "JSONB Verify")

    mcq_data = {
        "question": "What is the worst-case time complexity of QuickSort?",
        "options": [
            {"id": "c1", "text": "O(n)"},
            {"id": "c2", "text": "O(n log n)"},
            {"id": "c3", "text": "O(n^2)"},
            {"id": "c4", "text": "O(2^n)"}
        ],
        "correctOptionId": "c3",
        "explanation": "QuickSort degrades to O(n^2) when poor pivot choices cause unbalanced partitions.",
        "marks": 3
    }

    create_payload = {
        "courseId": str(course.id),
        "title": "QuickSort Complexity Analysis",
        "contentType": "mcq",
        "difficulty": "hard",
        "bloomLevel": "Analyze",
        "content": mcq_data
    }

    create_res = client.post("/api/v1/contents", json=create_payload, headers=headers)
    assert create_res.status_code == 201
    content_id = create_res.json()["id"]

    # 1. Fetch via GET API
    get_res = client.get(f"/api/v1/contents/{content_id}", headers=headers)
    assert get_res.status_code == 200
    retrieved = get_res.json()
    assert retrieved["content"]["question"] == mcq_data["question"]
    assert retrieved["content"]["options"] == mcq_data["options"]
    assert retrieved["content"]["correctOptionId"] == mcq_data["correctOptionId"]
    assert retrieved["content"]["explanation"] == mcq_data["explanation"]
    assert retrieved["content"]["marks"] == 3

    # 2. Direct database query check on JSONB column
    db_content = db_session.query(Content).filter(Content.id == uuid.UUID(content_id)).first()
    assert db_content is not None
    assert db_content.content_data["question"] == mcq_data["question"]
    assert len(db_content.content_data["options"]) == 4
    assert db_content.content_data["correctOptionId"] == "c3"
    assert db_content.content_data["marks"] == 3
