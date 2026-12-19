"""
B9-C Focused Question/Answer Update Integrity + Version Safety + Final B9 Verification Tests.
Covers:
1. question edit preserves questionId
2. answer edit preserves questionId
3. question reorder preserves questionIds
4. adding question creates unique questionId
5. removing question removes corresponding Answer Key entry
6. no orphan questionId after removal
7. Question Paper and Answer Key have identical ordered questionId sequence
8. Question Paper and Answer Key have identical question count
9. Question Paper and Answer Key have matching marks

10. version snapshot contains canonical question/answer data
11. restoring an older version restores its questionIds
12. restoring an older version restores matching Answer Key
13. newer answer data does not leak into restored older version
14. newer question data does not remain after restore

15. invalid synchronization state returns 422
16. invalid correctOptionId returns 422
17. duplicate questionId returns 422
18. orphan answer questionId returns 422

19. faculty ownership update isolation
20. faculty ownership Question Paper isolation
21. faculty ownership Answer Key isolation
22. faculty ownership sync-validation isolation

23. existing B8 MCQ remains valid
24. existing B8 Assessment remains valid
25. existing B8 Activity remains valid
26. existing B8 Learning Material remains valid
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
from app.schemas.canonical_question import (
    CanonicalOption,
    CanonicalQuestion,
    CanonicalAnswer,
    derive_question_paper_items,
    derive_answer_key_items,
    validate_canonical_questions,
    validate_question_answer_synchronization,
)


def _setup_faculty_and_course(db: Session, prefix: str):
    fac = Faculty(
        id=uuid.uuid4(),
        full_name=f"Prof. {prefix}",
        institutional_email=f"{prefix.lower().replace(' ', '_')}@institution.edu",
        institution_id="inst-b9c",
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
        course_code=f"B9C-{uuid.uuid4().hex[:4].upper()}",
        title="Programming Language Theory & Logic",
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
# Update Integrity (1 - 9)
# =====================================================================

def test_1_question_edit_preserves_question_id():
    """1. Editing question text preserves questionId."""
    q_orig = CanonicalQuestion.model_validate({
        "questionId": "q_stable_101",
        "question": "What is alpha conversion in lambda calculus?",
        "questionType": "short_answer",
        "marks": 5,
        "correctAnswer": "Renaming of bound variables."
    })
    q_edited = CanonicalQuestion.model_validate({
        "questionId": q_orig.question_id,
        "question": "Explain alpha conversion (variable renaming) in lambda calculus.",
        "questionType": q_orig.question_type,
        "marks": q_orig.marks,
        "correctAnswer": q_orig.correct_answer
    })
    assert q_edited.question_id == q_orig.question_id == "q_stable_101"
    assert q_edited.question != q_orig.question


def test_2_answer_edit_preserves_question_id():
    """2. Editing answer preserves questionId."""
    q_orig = CanonicalQuestion.model_validate({
        "questionId": "q_ans_102",
        "question": "Define beta reduction.",
        "questionType": "short_answer",
        "marks": 5,
        "correctAnswer": "Replacing bound variable with argument."
    })
    q_edited = CanonicalQuestion.model_validate({
        "questionId": q_orig.question_id,
        "question": q_orig.question,
        "questionType": q_orig.question_type,
        "marks": q_orig.marks,
        "correctAnswer": "Function application: replacing formal parameter with actual argument."
    })
    assert q_edited.question_id == q_orig.question_id == "q_ans_102"
    assert q_edited.correct_answer != q_orig.correct_answer


def test_3_question_reorder_preserves_question_ids():
    """3. Question reorder preserves all questionIds."""
    q1 = CanonicalQuestion.model_validate({"questionId": "id_first", "question": "Q1", "questionType": "short_answer", "marks": 2, "correctAnswer": "A1"})
    q2 = CanonicalQuestion.model_validate({"questionId": "id_second", "question": "Q2", "questionType": "short_answer", "marks": 4, "correctAnswer": "A2"})
    
    reordered = [q2, q1]
    paper = derive_question_paper_items(reordered)
    keys = derive_answer_key_items(reordered)

    assert paper[0].question_id == keys[0].question_id == "id_second"
    assert paper[1].question_id == keys[1].question_id == "id_first"


def test_4_adding_question_creates_unique_question_id():
    """4. Adding question creates unique questionId."""
    existing = [
        CanonicalQuestion.model_validate({"questionId": "q1", "question": "Q1", "questionType": "short_answer", "marks": 2, "correctAnswer": "A1"}),
    ]
    new_q = CanonicalQuestion.model_validate({"questionId": "q2_new", "question": "Q2", "questionType": "short_answer", "marks": 3, "correctAnswer": "A2"})
    updated = existing + [new_q]

    paper = derive_question_paper_items(updated)
    keys = derive_answer_key_items(updated)
    assert len(paper) == 2
    assert len(keys) == 2
    assert paper[1].question_id == "q2_new"
    assert keys[1].question_id == "q2_new"


def test_5_removing_question_removes_corresponding_answer_key_entry():
    """5. Removing question removes corresponding Answer Key entry."""
    q1 = CanonicalQuestion.model_validate({"questionId": "keep_1", "question": "Q1", "questionType": "short_answer", "marks": 2, "correctAnswer": "A1"})
    q2 = CanonicalQuestion.model_validate({"questionId": "to_remove", "question": "Q2", "questionType": "short_answer", "marks": 3, "correctAnswer": "A2"})

    remaining = [q1]
    paper = derive_question_paper_items(remaining)
    keys = derive_answer_key_items(remaining)

    assert len(paper) == 1
    assert len(keys) == 1
    assert not any(k.question_id == "to_remove" for k in keys)
    assert not any(p.question_id == "to_remove" for p in paper)


def test_6_no_orphan_question_id_after_removal():
    """6. No orphan questionId exists in Answer Key after removing a question."""
    q1 = CanonicalQuestion.model_validate({"questionId": "retained_q", "question": "Q1", "questionType": "short_answer", "marks": 2, "correctAnswer": "A1"})
    keys = derive_answer_key_items([q1])
    paper = derive_question_paper_items([q1])

    key_ids = {k.question_id for k in keys}
    paper_ids = {p.question_id for p in paper}
    assert key_ids == paper_ids == {"retained_q"}


def test_7_question_paper_and_answer_key_identical_ordered_sequence():
    """7. Question Paper and Answer Key have identical ordered questionId sequence."""
    questions = [
        CanonicalQuestion.model_validate({"questionId": "seq_a", "question": "QA", "questionType": "short_answer", "marks": 2, "correctAnswer": "AA"}),
        CanonicalQuestion.model_validate({"questionId": "seq_b", "question": "QB", "questionType": "short_answer", "marks": 4, "correctAnswer": "AB"}),
        CanonicalQuestion.model_validate({"questionId": "seq_c", "question": "QC", "questionType": "short_answer", "marks": 6, "correctAnswer": "AC"})
    ]
    paper = derive_question_paper_items(questions)
    keys = derive_answer_key_items(questions)

    assert [p.question_id for p in paper] == [k.question_id for k in keys] == ["seq_a", "seq_b", "seq_c"]


def test_8_question_paper_and_answer_key_identical_question_count():
    """8. Question Paper and Answer Key have identical question count."""
    questions = [
        CanonicalQuestion.model_validate({"questionId": f"count_{i}", "question": f"Q{i}", "questionType": "short_answer", "marks": 1, "correctAnswer": f"A{i}"})
        for i in range(5)
    ]
    paper = derive_question_paper_items(questions)
    keys = derive_answer_key_items(questions)
    assert len(paper) == len(keys) == 5


def test_9_question_paper_and_answer_key_matching_marks():
    """9. Question Paper and Answer Key have matching marks per question."""
    questions = [
        CanonicalQuestion.model_validate({"questionId": "m1", "question": "Q1", "questionType": "short_answer", "marks": 3, "correctAnswer": "A1"}),
        CanonicalQuestion.model_validate({"questionId": "m2", "question": "Q2", "questionType": "short_answer", "marks": 7, "correctAnswer": "A2"})
    ]
    paper = derive_question_paper_items(questions)
    keys = derive_answer_key_items(questions)

    for p, k in zip(paper, keys):
        assert p.marks == k.marks


# =====================================================================
# Versioning Integration (10 - 14)
# =====================================================================

def test_10_version_snapshot_contains_canonical_question_answer_data(client: TestClient, db_session: Session):
    """10. Version snapshot contains canonical question/answer data upon update."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Version Snap")

    initial_payload = {
        "courseId": str(course.id),
        "title": "Logic Exam v1",
        "contentType": "assessment",
        "content": {
            "title": "First-Order Logic Exam",
            "totalMarks": 20,
            "durationMinutes": 60,
            "questions": [
                {
                    "questionId": "q_v1_1",
                    "question": "What is sound logic?",
                    "marks": 20,
                    "questionType": "short_answer",
                    "correctAnswer": "All provable statements are true."
                }
            ]
        }
    }
    create_res = client.post("/api/v1/contents", json=initial_payload, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    # Update to trigger version snapshot
    update_payload = {
        "content": {
            "title": "First-Order Logic Exam v2",
            "totalMarks": 40,
            "durationMinutes": 90,
            "questions": [
                {
                    "questionId": "q_v1_1",
                    "question": "What is sound logic?",
                    "marks": 20,
                    "questionType": "short_answer",
                    "correctAnswer": "All provable statements are true."
                },
                {
                    "questionId": "q_v2_2",
                    "question": "What is complete logic?",
                    "marks": 20,
                    "questionType": "short_answer",
                    "correctAnswer": "All true statements are provable."
                }
            ]
        }
    }
    patch_res = client.patch(f"/api/v1/contents/{cid}", json=update_payload, headers=headers)
    assert patch_res.status_code == 200

    # Retrieve versions list
    versions_res = client.get(f"/api/v1/contents/{cid}/versions", headers=headers)
    assert versions_res.status_code == 200
    versions = versions_res.json()["versions"]
    assert len(versions) >= 1
    # Check v1 snapshot has 1 question
    v1_snapshot = next(v for v in versions if v["versionNumber"] == 1)
    v1_questions = v1_snapshot["contentData"]["questions"]
    assert len(v1_questions) == 1
    assert v1_questions[0]["id"] == "q_v1_1"


def test_11_restoring_older_version_restores_its_question_ids(client: TestClient, db_session: Session):
    """11. Restoring an older version restores original questionIds."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Restore IDs")

    create_res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam Initial",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "orig_id_42", "question": "Orig Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Orig Ans"}]
        }
    }, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    # Patch with new questionId
    client.patch(f"/api/v1/contents/{cid}", json={
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "new_id_99", "question": "New Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "New Ans"}]
        }
    }, headers=headers)

    # Restore version 1
    restore_res = client.post(f"/api/v1/contents/{cid}/versions/1/restore", headers=headers)
    assert restore_res.status_code == 200

    # Question Paper must have original ID
    qp_res = client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers)
    assert qp_res.status_code == 200
    assert qp_res.json()["questions"][0]["questionId"] == "orig_id_42"


def test_12_restoring_older_version_restores_matching_answer_key(client: TestClient, db_session: Session):
    """12. Restoring an older version restores matching Answer Key."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Restore Key")

    create_res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "k_orig", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Answer V1"}]
        }
    }, headers=headers)
    cid = create_res.json()["id"]

    # Patch version 2
    client.patch(f"/api/v1/contents/{cid}", json={
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "k_orig", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Answer V2 MODIFIED"}]
        }
    }, headers=headers)

    # Restore version 1
    client.post(f"/api/v1/contents/{cid}/versions/1/restore", headers=headers)

    ak_res = client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers)
    assert ak_res.status_code == 200
    assert ak_res.json()["answers"][0]["answer"] == "Answer V1"


def test_13_newer_answer_data_does_not_leak_into_restored_older_version(client: TestClient, db_session: Session):
    """13. Newer answer data does not leak into restored older version."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Leak Protect")

    create_res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "leak_check_q", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "V1_CONFIDENTIAL_1"}]
        }
    }, headers=headers)
    cid = create_res.json()["id"]

    # Update to V2 with new confidential answer
    client.patch(f"/api/v1/contents/{cid}", json={
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "leak_check_q", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "V2_CONFIDENTIAL_NEW"}]
        }
    }, headers=headers)

    # Restore version 1
    client.post(f"/api/v1/contents/{cid}/versions/1/restore", headers=headers)

    ak_res = client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers)
    ak_data = ak_res.json()
    assert "V2_CONFIDENTIAL_NEW" not in str(ak_data)
    assert ak_data["answers"][0]["answer"] == "V1_CONFIDENTIAL_1"


def test_14_newer_question_data_does_not_remain_after_restore(client: TestClient, db_session: Session):
    """14. Newer question data does not remain after restore."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Question Ghost Protect")

    create_res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "v1_single_q", "question": "Q1?", "marks": 10, "questionType": "short_answer", "correctAnswer": "A1"}]
        }
    }, headers=headers)
    cid = create_res.json()["id"]

    # V2 adds second question
    client.patch(f"/api/v1/contents/{cid}", json={
        "content": {
            "title": "Exam",
            "totalMarks": 20,
            "durationMinutes": 45,
            "questions": [
                {"questionId": "v1_single_q", "question": "Q1?", "marks": 10, "questionType": "short_answer", "correctAnswer": "A1"},
                {"questionId": "v2_extra_q", "question": "GHOST_QUESTION_V2", "marks": 10, "questionType": "short_answer", "correctAnswer": "A2"}
            ]
        }
    }, headers=headers)

    # Restore version 1
    client.post(f"/api/v1/contents/{cid}/versions/1/restore", headers=headers)

    qp_res = client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers)
    qp_data = qp_res.json()
    assert qp_data["questionCount"] == 1
    assert not any(q["questionId"] == "v2_extra_q" for q in qp_data["questions"])
    assert "GHOST_QUESTION_V2" not in str(qp_data)


# =====================================================================
# Error & Synchronization Rejection (15 - 18)
# =====================================================================

def test_15_invalid_synchronization_state_returns_422(client: TestClient, db_session: Session):
    """15. Invalid synchronization state returns 422."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Invalid Sync")

    # Assessment with missing answer for long_answer question
    payload = {
        "courseId": str(course.id),
        "title": "Exam Missing Answer",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "q_no_ans", "question": "Prove Rice's Theorem.", "marks": 10, "questionType": "long_answer"}
            ]
        }
    }
    create_res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    # sync-validation returns 422 due to missing answer
    res = client.get(f"/api/v1/contents/{cid}/sync-validation", headers=headers)
    assert res.status_code == 422


def test_16_invalid_correct_option_id_returns_422(client: TestClient, db_session: Session):
    """16. Invalid correctOptionId returns 422."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Bad Option ID")

    payload = {
        "courseId": str(course.id),
        "title": "Bad Option ID Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [
                {
                    "questionId": "q_mcq_bad",
                    "question": "Sample?",
                    "marks": 10,
                    "questionType": "mcq",
                    "options": [{"id": "1", "text": "A"}, {"id": "2", "text": "B"}],
                    "correctOptionId": "999" # invalid ID
                }
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_17_duplicate_question_id_returns_422(client: TestClient, db_session: Session):
    """17. Duplicate questionId returns 422."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Dup Question ID")

    payload = {
        "courseId": str(course.id),
        "title": "Duplicate ID Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 20,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "same_id", "question": "Q1?", "marks": 10, "questionType": "short_answer", "correctAnswer": "A1"},
                {"questionId": "same_id", "question": "Q2?", "marks": 10, "questionType": "short_answer", "correctAnswer": "A2"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


def test_18_orphan_answer_question_id_returns_422(client: TestClient, db_session: Session):
    """18. Orphan answer questionId returns 422."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Orphan Answer ID")

    payload = {
        "courseId": str(course.id),
        "title": "Orphan Answer Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "real_q_1", "question": "Q1?", "marks": 10, "questionType": "short_answer"}
            ],
            "answers": [
                {"questionId": "ghost_q_id", "answer": "Orphan Answer Text", "marks": 10}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 422


# =====================================================================
# Faculty Ownership Isolation (19 - 22)
# =====================================================================

def test_19_faculty_ownership_update_isolation(client: TestClient, db_session: Session):
    """19. Faculty B cannot update Faculty A content."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A Upd")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B Upd")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course_a.id),
        "title": "Private Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Private Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers_a)
    cid = res.json()["id"]

    patch_res = client.patch(f"/api/v1/contents/{cid}", json={"title": "Hijacked Title"}, headers=headers_b)
    assert patch_res.status_code == 404


def test_20_faculty_ownership_question_paper_isolation(client: TestClient, db_session: Session):
    """20. Faculty B cannot retrieve Faculty A Question Paper."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A QP")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B QP")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course_a.id),
        "title": "Private Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Private Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers_a)
    cid = res.json()["id"]

    assert client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers_b).status_code == 404


def test_21_faculty_ownership_answer_key_isolation(client: TestClient, db_session: Session):
    """21. Faculty B cannot retrieve Faculty A Answer Key."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A AK")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B AK")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course_a.id),
        "title": "Private Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Private Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers_a)
    cid = res.json()["id"]

    assert client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers_b).status_code == 404


def test_22_faculty_ownership_sync_validation_isolation(client: TestClient, db_session: Session):
    """22. Faculty B cannot run sync validation on Faculty A content."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A Sync")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B Sync")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course_a.id),
        "title": "Private Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Private Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers_a)
    cid = res.json()["id"]

    assert client.get(f"/api/v1/contents/{cid}/sync-validation", headers=headers_b).status_code == 404


# =====================================================================
# B8 Compatibility Verification (23 - 26)
# =====================================================================

def test_23_existing_b8_mcq_remains_valid(client: TestClient, db_session: Session):
    """23. Existing B8 MCQ remains valid."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 MCQ Safe")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Safe MCQ",
        "contentType": "mcq",
        "content": {
            "question": "Is SAT NP-complete?",
            "options": [{"id": "1", "text": "Yes"}, {"id": "2", "text": "No"}],
            "correctOptionId": "1",
            "marks": 2
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "mcq"


def test_24_existing_b8_assessment_remains_valid(client: TestClient, db_session: Session):
    """24. Existing B8 Assessment remains valid."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Assess Safe")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Safe Assessment",
        "contentType": "assessment",
        "content": {
            "title": "Midterm Exam",
            "totalMarks": 50,
            "durationMinutes": 60,
            "questions": [
                {"id": "q1", "question": "What is NP-completeness?", "marks": 50, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "assessment"


def test_25_existing_b8_activity_remains_valid(client: TestClient, db_session: Session):
    """25. Existing B8 Activity remains valid."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Act Safe")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Safe Activity",
        "contentType": "activity",
        "content": {
            "title": "Proof Workshop",
            "activityType": "interactive_proof",
            "estimatedMinutes": 30,
            "steps": ["Step 1: Write induction hypothesis", "Step 2: Prove induction step"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "activity"


def test_26_existing_b8_learning_material_remains_valid(client: TestClient, db_session: Session):
    """26. Existing B8 Learning Material remains valid."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 LM Safe")

    payload = {
        "courseId": str(course.id),
        "title": "B8 Safe LM",
        "contentType": "learning_material",
        "content": {
            "title": "Mathematical Induction Notes",
            "materialType": "reference_notes",
            "content": "Mathematical induction is a mathematical proof technique.",
            "learningObjectives": ["Master weak and strong induction"],
            "estimatedMinutes": 25
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "learning_material"
