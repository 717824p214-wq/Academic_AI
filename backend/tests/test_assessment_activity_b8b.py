"""
B8-B Focused Assessment and Activity Schema, API, and Persistence Tests
Covers:
Assessment:
1. valid assessment
2. empty required field rejection
3. empty questions rejection
4. duplicate question IDs
5. invalid question marks
6. invalid totalMarks
7. invalid duration
8. invalid content_type/payload combination

Activity:
9. valid activity
10. invalid title
11. invalid activityType
12. invalid estimatedMinutes
13. invalid steps
14. invalid objectives

Also verifies:
- JSONB persistence
- valid update
- invalid update rejected without corrupting existing data
- faculty ownership remains enforced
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
        institution_id="inst-b8b",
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
        course_code=f"CRS-{uuid.uuid4().hex[:4].upper()}",
        title="Software Engineering",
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
# Assessment Tests (1 - 8)
# =====================================================================

def test_1_valid_assessment(client: TestClient, db_session: Session):
    """1. Valid assessment creation with questions, totalMarks, and durationMinutes."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Assessment Valid")

    payload = {
        "courseId": str(course.id),
        "title": "Midterm Examination",
        "contentType": "assessment",
        "difficulty": "medium",
        "bloomLevel": "Apply",
        "content": {
            "title": "Midterm Exam on Data Structures",
            "description": "Comprehensive test of modules 1 through 3.",
            "instructions": "Answer all questions. Calculators permitted.",
            "totalMarks": 50,
            "durationMinutes": 90,
            "questions": [
                {
                    "id": "q1",
                    "question": "What is the worst-case complexity of merge sort?",
                    "marks": 10,
                    "questionType": "short_answer"
                },
                {
                    "id": "q2",
                    "question": "Explain Dijkstra algorithm with a pseudocode example.",
                    "marks": 20,
                    "questionType": "long_answer"
                },
                {
                    "id": "q3",
                    "question": "Which of these is a balanced binary search tree?",
                    "marks": 20,
                    "questionType": "mcq"
                }
            ]
        }
    }

    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["contentType"] == "assessment"
    assert data["content"]["totalMarks"] == 50
    assert data["content"]["durationMinutes"] == 90
    assert len(data["content"]["questions"]) == 3


def test_2_empty_required_field_rejection(client: TestClient, db_session: Session):
    """2. Empty required field rejection (e.g. empty title or empty question text)."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Empty Required")

    payload = {
        "courseId": str(course.id),
        "title": "Exam With Empty Question",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 20,
            "durationMinutes": 30,
            "questions": [
                {"id": "q1", "question": "   ", "marks": 20, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_3_empty_questions_rejection(client: TestClient, db_session: Session):
    """3. Empty questions list rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Empty Questions")

    payload = {
        "courseId": str(course.id),
        "title": "Exam Without Questions",
        "contentType": "assessment",
        "content": {
            "title": "Empty Questions Exam",
            "totalMarks": 50,
            "durationMinutes": 60,
            "questions": []
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_4_duplicate_question_ids(client: TestClient, db_session: Session):
    """4. Duplicate question IDs rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Duplicate IDs")

    payload = {
        "courseId": str(course.id),
        "title": "Exam Duplicate Question IDs",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 40,
            "durationMinutes": 60,
            "questions": [
                {"id": "dup-id", "question": "Question 1", "marks": 20, "questionType": "short_answer"},
                {"id": "dup-id", "question": "Question 2", "marks": 20, "questionType": "long_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_5_invalid_question_marks(client: TestClient, db_session: Session):
    """5. Invalid question marks (<= 0) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Marks")

    payload = {
        "courseId": str(course.id),
        "title": "Exam Zero Marks",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 50,
            "durationMinutes": 60,
            "questions": [
                {"id": "q1", "question": "Question with zero marks", "marks": 0, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_6_invalid_total_marks(client: TestClient, db_session: Session):
    """6. Invalid totalMarks (<= 0) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Total")

    payload = {
        "courseId": str(course.id),
        "title": "Exam Zero Total Marks",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 0,
            "durationMinutes": 60,
            "questions": [
                {"id": "q1", "question": "Question 1", "marks": 10, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_7_invalid_duration(client: TestClient, db_session: Session):
    """7. Invalid durationMinutes (<= 0) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Duration")

    payload = {
        "courseId": str(course.id),
        "title": "Exam Negative Duration",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 100,
            "durationMinutes": -15,
            "questions": [
                {"id": "q1", "question": "Question 1", "marks": 10, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_8_invalid_assessment_content_type_payload_combination(client: TestClient, db_session: Session):
    """8. Invalid assessment content_type / payload combination rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Mismatched Assessment")

    payload = {
        "courseId": str(course.id),
        "title": "Assessment With Random Payload",
        "contentType": "assessment",
        "content": {
            "random_field": "not an assessment payload",
            "steps": ["Step 1", "Step 2"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


# =====================================================================
# Activity Tests (9 - 14)
# =====================================================================

def test_9_valid_activity(client: TestClient, db_session: Session):
    """9. Valid activity creation with activityType, estimatedMinutes, objectives, and steps."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Activity Valid")

    payload = {
        "courseId": str(course.id),
        "title": "Collaborative Code Review Workshop",
        "contentType": "activity",
        "difficulty": "medium",
        "bloomLevel": "Analyze",
        "content": {
            "title": "Code Review Workshop",
            "description": "Hands-on peer review of pull requests.",
            "instructions": "Work in pairs of two. Review against clean code guidelines.",
            "activityType": "group_peer_review",
            "estimatedMinutes": 45,
            "objectives": [
                "Identify common anti-patterns in asynchronous code",
                "Construct constructive code review feedback comments"
            ],
            "steps": [
                "Clone the target demonstration repository",
                "Inspect the pull request diff for memory leaks and race conditions",
                "Submit inline review comments with recommendations",
                "Discuss findings in the 15-minute retrospective"
            ]
        }
    }

    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["contentType"] == "activity"
    assert data["content"]["activityType"] == "group_peer_review"
    assert data["content"]["estimatedMinutes"] == 45
    assert len(data["content"]["objectives"]) == 2
    assert len(data["content"]["steps"]) == 4


def test_10_invalid_title(client: TestClient, db_session: Session):
    """10. Invalid activity title rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Activity Title")

    payload = {
        "courseId": str(course.id),
        "title": "Activity Blank Inner Title",
        "contentType": "activity",
        "content": {
            "title": "   ",
            "activityType": "lab_exercise",
            "estimatedMinutes": 30,
            "steps": ["Step 1: Open IDE"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_11_invalid_activity_type(client: TestClient, db_session: Session):
    """11. Invalid activityType rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Activity Type")

    payload = {
        "courseId": str(course.id),
        "title": "Blank Activity Type",
        "contentType": "activity",
        "content": {
            "title": "Debugging Lab",
            "activityType": "  ",
            "estimatedMinutes": 30,
            "steps": ["Step 1: Set breakpoints"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_12_invalid_estimated_minutes(client: TestClient, db_session: Session):
    """12. Invalid estimatedMinutes (<= 0) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Minutes")

    payload = {
        "courseId": str(course.id),
        "title": "Zero Minutes Activity",
        "contentType": "activity",
        "content": {
            "title": "Micro Lab",
            "activityType": "quick_quiz",
            "estimatedMinutes": 0,
            "steps": ["Step 1: Submit answers"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_13_invalid_steps(client: TestClient, db_session: Session):
    """13. Invalid steps (empty list or empty step string) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Steps")

    # Empty steps array
    payload1 = {
        "courseId": str(course.id),
        "title": "No Steps Activity",
        "contentType": "activity",
        "content": {
            "title": "Activity Without Steps",
            "activityType": "lab",
            "estimatedMinutes": 20,
            "steps": []
        }
    }
    res1 = client.post("/api/v1/contents", json=payload1, headers=headers)
    assert res1.status_code == 422

    # Step with blank string
    payload2 = {
        "courseId": str(course.id),
        "title": "Blank Step Activity",
        "contentType": "activity",
        "content": {
            "title": "Activity Blank Step",
            "activityType": "lab",
            "estimatedMinutes": 20,
            "steps": ["   "]
        }
    }
    res2 = client.post("/api/v1/contents", json=payload2, headers=headers)
    assert res2.status_code == 422


def test_14_invalid_objectives(client: TestClient, db_session: Session):
    """14. Invalid objectives (contains empty string) rejection."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Invalid Objectives")

    payload = {
        "courseId": str(course.id),
        "title": "Blank Objective Activity",
        "contentType": "activity",
        "content": {
            "title": "Activity Bad Objectives",
            "activityType": "discussion",
            "estimatedMinutes": 25,
            "objectives": ["Valid objective", "   "],
            "steps": ["Step 1: Read prompt"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


# =====================================================================
# Persistence, Updates, and Faculty Ownership
# =====================================================================

def test_15_assessment_jsonb_persistence_and_update(client: TestClient, db_session: Session):
    """Verifies JSONB persistence, valid update, and invalid update rejection for assessment."""
    faculty, course, headers = _setup_faculty_and_course(db_session, "Assessment Persist")

    initial_assessment = {
        "title": "Initial Assessment",
        "totalMarks": 100,
        "durationMinutes": 120,
        "questions": [
            {"id": "q1", "question": "Define recursion.", "marks": 100, "questionType": "short_answer"}
        ]
    }
    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Assessment Item", "contentType": "assessment", "content": initial_assessment},
        headers=headers,
    )
    assert create_res.status_code == 201
    content_id = create_res.json()["id"]

    # Valid update
    valid_update = {
        "content": {
            "title": "Updated Assessment Title",
            "totalMarks": 80,
            "durationMinutes": 90,
            "questions": [
                {"id": "q1", "question": "Updated question?", "marks": 40, "questionType": "short_answer"},
                {"id": "q2", "question": "Second question?", "marks": 40, "questionType": "long_answer"}
            ]
        }
    }
    patch_res = client.patch(f"/api/v1/contents/{content_id}", json=valid_update, headers=headers)
    assert patch_res.status_code == 200
    assert patch_res.json()["content"]["totalMarks"] == 80
    assert len(patch_res.json()["content"]["questions"]) == 2

    # Invalid update: duplicate question IDs
    invalid_update = {
        "content": {
            "title": "Broken Assessment",
            "totalMarks": 50,
            "durationMinutes": 60,
            "questions": [
                {"id": "dup", "question": "Q1", "marks": 25, "questionType": "short_answer"},
                {"id": "dup", "question": "Q2", "marks": 25, "questionType": "short_answer"}
            ]
        }
    }
    bad_patch = client.patch(f"/api/v1/contents/{content_id}", json=invalid_update, headers=headers)
    assert bad_patch.status_code == 422

    # Verify existing DB data was not corrupted
    get_res = client.get(f"/api/v1/contents/{content_id}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["content"]["totalMarks"] == 80


def test_16_activity_faculty_ownership_enforcement(client: TestClient, db_session: Session):
    """Verifies that faculty ownership remains strictly enforced for activities."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Owner A")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Owner B")

    act_payload = {
        "courseId": str(course_a.id),
        "title": "Faculty A Activity",
        "contentType": "activity",
        "content": {
            "title": "Private Workshop",
            "activityType": "workshop",
            "estimatedMinutes": 60,
            "steps": ["Step 1: Start workshop"]
        }
    }
    create_res = client.post("/api/v1/contents", json=act_payload, headers=headers_a)
    assert create_res.status_code == 201
    content_id = create_res.json()["id"]

    # Faculty B attempts to view or update Faculty A's activity -> 404
    get_res_b = client.get(f"/api/v1/contents/{content_id}", headers=headers_b)
    assert get_res_b.status_code == 404

    patch_res_b = client.patch(
        f"/api/v1/contents/{content_id}",
        json={"title": "Unauthorized Hijack"},
        headers=headers_b,
    )
    assert patch_res_b.status_code == 404
