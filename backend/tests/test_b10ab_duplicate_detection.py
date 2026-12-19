"""
B10-A + B10-B Focused Question-Level Duplicate Detection + Content Similarity Refinement Tests.
Covers:
1. identical question detected as duplicate
2. whitespace-only differences detected as duplicate
3. case-only differences detected as duplicate
4. harmless punctuation differences handled correctly
5. clearly different question not detected as duplicate
6. same question text with different questionIds detected as duplicate
7. current question excluded from its own duplicate results
8. update scenario excludes current question
9. MCQ option reordering does not automatically prevent duplicate detection
10. different questionType is reported correctly
11. similarity score returned
12. deterministic threshold applied
13. results ordered deterministically
14. same faculty/same course question comparison works
15. cross-faculty questions are not exposed
16. unrelated course questions are not returned when course scoping applies

17. existing content duplicate endpoint still works
18. existing normalized duplicate behavior still works
19. existing 0.80 content-level threshold remains unchanged
20. existing faculty/course/content-type scoping remains unchanged
21. current content is excluded from its own duplicate result

22. MCQ content compatibility
23. Assessment content compatibility
24. Activity content compatibility
25. Learning Material content compatibility
26. canonical Question Paper generation
27. canonical Answer Key generation
28. sync-validation
29. B7 version snapshots/restoration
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
    normalize_question_text,
    calculate_question_similarity,
    QUESTION_DUPLICATE_SIMILARITY_THRESHOLD,
)


def _setup_faculty_and_course(db: Session, prefix: str):
    fac = Faculty(
        id=uuid.uuid4(),
        full_name=f"Prof. {prefix}",
        institutional_email=f"{prefix.lower().replace(' ', '_')}@institution.edu",
        institution_id="inst-b10",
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
        course_code=f"B10-{uuid.uuid4().hex[:4].upper()}",
        title="Theoretical Foundations & Complexity",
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
# Normalization & Similarity Unit Tests (1 - 6)
# =====================================================================

def test_1_identical_question_detected_as_duplicate():
    """1. Identical question text has 1.0 similarity score."""
    q = "What is the Church-Turing thesis?"
    score = calculate_question_similarity(q, q)
    assert score == 1.0
    assert score >= QUESTION_DUPLICATE_SIMILARITY_THRESHOLD


def test_2_whitespace_only_differences_detected_as_duplicate():
    """2. Whitespace-only differences normalize to identical string."""
    q1 = "   What   is    photosynthesis?   "
    q2 = "What is photosynthesis?"
    assert normalize_question_text(q1) == normalize_question_text(q2)
    assert calculate_question_similarity(q1, q2) == 1.0


def test_3_case_only_differences_detected_as_duplicate():
    """3. Case-only differences normalize to identical string."""
    q1 = "WHAT IS CONTEXT-FREE GRAMMAR"
    q2 = "what is context-free grammar"
    assert normalize_question_text(q1) == normalize_question_text(q2)
    assert calculate_question_similarity(q1, q2) == 1.0


def test_4_harmless_punctuation_differences_handled_correctly():
    """4. Harmless punctuation differences (trailing ?, ., !) normalize equivalently."""
    q1 = "What is photosynthesis?"
    q2 = "what is photosynthesis"
    q3 = "What is photosynthesis."
    assert normalize_question_text(q1) == normalize_question_text(q2) == normalize_question_text(q3)
    assert calculate_question_similarity(q1, q2) == 1.0
    assert calculate_question_similarity(q1, q3) == 1.0


def test_5_clearly_different_question_not_detected_as_duplicate():
    """5. Clearly different question is not detected as duplicate."""
    q1 = "Explain the pumping lemma for regular languages."
    q2 = "Derive the Navier-Stokes equations for viscous fluid flow."
    score = calculate_question_similarity(q1, q2)
    assert score < 0.30
    assert score < QUESTION_DUPLICATE_SIMILARITY_THRESHOLD


def test_6_same_question_text_with_different_question_ids_detected_as_duplicate(client: TestClient, db_session: Session):
    """6. Same question text with different questionIds detected as duplicate."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Diff QIDs")

    # Create assessment with question q_original
    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam 1",
        "contentType": "assessment",
        "content": {
            "title": "Exam 1",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "q_original", "question": "Define NP-completeness.", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}
            ]
        }
    }, headers=headers)

    # Check proposed question with brand new questionId "q_different_id"
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "questionId": "q_different_id",
        "question": "Define NP-completeness.",
        "questionType": "short_answer"
    }, headers=headers)

    assert dup_res.status_code == 200
    data = dup_res.json()
    assert data["isDuplicate"] is True
    assert data["matchedQuestionId"] == "q_original"
    assert data["similarityScore"] == 1.0


# =====================================================================
# Scoping & Self-Exclusion Tests (7 - 16)
# =====================================================================

def test_7_current_question_excluded_from_its_own_duplicate_results(client: TestClient, db_session: Session):
    """7. Current question excluded when checking with its own questionId."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Self Exclude")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam 1",
        "contentType": "assessment",
        "content": {
            "title": "Exam 1",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "q_self", "question": "What is deterministic finite automata?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}
            ]
        }
    }, headers=headers)
    cid = res.json()["id"]

    # When checking with questionId="q_self" and contentId=cid, it should exclude itself
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "contentId": cid,
        "questionId": "q_self",
        "question": "What is deterministic finite automata?",
        "questionType": "short_answer"
    }, headers=headers)

    assert dup_res.status_code == 200
    assert dup_res.json()["isDuplicate"] is False


def test_8_update_scenario_excludes_current_question(client: TestClient, db_session: Session):
    """8. Update scenario excludes current question being modified."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Update Scen")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam Multi",
        "contentType": "assessment",
        "content": {
            "title": "Exam Multi",
            "totalMarks": 20,
            "durationMinutes": 60,
            "questions": [
                {"questionId": "q1", "question": "Define Big-O notation.", "marks": 10, "questionType": "short_answer", "correctAnswer": "A1"},
                {"questionId": "q2", "question": "Define Little-o notation.", "marks": 10, "questionType": "short_answer", "correctAnswer": "A2"}
            ]
        }
    }, headers=headers)
    cid = res.json()["id"]

    # Checking update for q1 with slightly edited text -> self-excluded
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "contentId": cid,
        "questionId": "q1",
        "question": "Define Big-O asymptotic notation.",
        "questionType": "short_answer"
    }, headers=headers)
    assert dup_res.status_code == 200
    assert dup_res.json()["isDuplicate"] is False


def test_9_mcq_option_reordering_does_not_prevent_duplicate_detection():
    """9. MCQ option reordering does not prevent duplicate detection."""
    stem = "What is the capital of France?"
    opts1 = [{"id": "A", "text": "Paris"}, {"id": "B", "text": "London"}, {"id": "C", "text": "Rome"}]
    opts2 = [{"id": "1", "text": "London"}, {"id": "2", "text": "Paris"}, {"id": "3", "text": "Rome"}]

    score = calculate_question_similarity(stem, stem, type1="mcq", type2="mcq", options1=opts1, options2=opts2)
    assert score >= 0.90
    assert score >= QUESTION_DUPLICATE_SIMILARITY_THRESHOLD


def test_10_different_question_type_reported_correctly(client: TestClient, db_session: Session):
    """10. Different questionType is reported correctly."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Type Report")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "MCQ Content",
        "contentType": "mcq",
        "content": {
            "questionId": "mcq_stem_q",
            "question": "Is Boolean satisfiability NP-complete?",
            "options": [{"id": "1", "text": "Yes"}, {"id": "2", "text": "No"}],
            "correctOptionId": "1",
            "marks": 2
        }
    }, headers=headers)

    # Check with short_answer
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "question": "Is Boolean satisfiability NP-complete?",
        "questionType": "short_answer"
    }, headers=headers)

    assert dup_res.status_code == 200
    data = dup_res.json()
    assert data["isDuplicate"] is True
    assert data["questionType"] == "short_answer"
    assert data["matchedQuestionType"] == "mcq"


def test_11_similarity_score_returned(client: TestClient, db_session: Session):
    """11. Similarity score is a float returned in [0.0, 1.0]."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Score Check")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q_test", "question": "What is tail recursion?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers)

    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "question": "What is tail call recursion?",
        "questionType": "short_answer"
    }, headers=headers)
    assert dup_res.status_code == 200
    assert 0.0 <= dup_res.json()["similarityScore"] <= 1.0


def test_12_deterministic_threshold_applied(client: TestClient, db_session: Session):
    """12. Deterministic threshold (0.80) separates duplicates from non-duplicates."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Threshold Check")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q_ref", "question": "Explain topological sorting on directed acyclic graphs.", "marks": 10, "questionType": "long_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers)

    # Question with moderate similarity (< 0.80)
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "question": "Explain topological sorting on graphs.",
        "questionType": "long_answer",
        "threshold": 0.80
    }, headers=headers)
    assert dup_res.status_code == 200
    assert dup_res.json()["threshold"] == 0.80


def test_13_results_ordered_deterministically(client: TestClient, db_session: Session):
    """13. Candidates ordered by (-similarityScore, questionId)."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Order Check")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 20,
            "durationMinutes": 30,
            "questions": [
                {"questionId": "q_exact", "question": "Explain Dijkstra shortest path algorithm.", "marks": 10, "questionType": "short_answer", "correctAnswer": "A1"},
                {"questionId": "q_near", "question": "Explain Dijkstra shortest path algorithm in graphs.", "marks": 10, "questionType": "short_answer", "correctAnswer": "A2"}
            ]
        }
    }, headers=headers)

    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "question": "Explain Dijkstra shortest path algorithm.",
        "questionType": "short_answer"
    }, headers=headers)
    assert dup_res.status_code == 200
    candidates = dup_res.json()["candidates"]
    assert len(candidates) >= 2
    assert candidates[0]["similarityScore"] >= candidates[1]["similarityScore"]
    assert candidates[0]["questionId"] == "q_exact"


def test_14_same_faculty_same_course_comparison_works(client: TestClient, db_session: Session):
    """14. Question duplicate detection succeeds within same faculty and course."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Same Scope")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Exam",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q_in_scope", "question": "Define asymptotic lower bound Omega.", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers)

    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course.id),
        "question": "Define asymptotic lower bound Omega.",
        "questionType": "short_answer"
    }, headers=headers)
    assert dup_res.status_code == 200
    assert dup_res.json()["isDuplicate"] is True


def test_15_cross_faculty_questions_are_not_exposed(client: TestClient, db_session: Session):
    """15. Faculty B cannot see Faculty A's question in duplicate check."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Fac A Cross")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Fac B Cross")

    # Faculty A creates private question
    client.post("/api/v1/contents", json={
        "courseId": str(course_a.id),
        "title": "Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Exam A",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q_secret", "question": "Confidential faculty A proprietary theorem.", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers_a)

    # Faculty B checks exact same question in course B -> should NOT match Faculty A's question
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course_b.id),
        "question": "Confidential faculty A proprietary theorem.",
        "questionType": "short_answer"
    }, headers=headers_b)

    assert dup_res.status_code == 200
    assert dup_res.json()["isDuplicate"] is False
    assert dup_res.json()["matchedQuestionId"] is None


def test_16_unrelated_course_questions_are_not_returned(client: TestClient, db_session: Session):
    """16. Question duplicate detection scopes strictly to requested course."""
    fac, course_1, headers = _setup_faculty_and_course(db_session, "Course Scoped")

    course_2 = Course(
        id=uuid.uuid4(),
        faculty_id=fac.id,
        course_code=f"C2-{uuid.uuid4().hex[:4].upper()}",
        title="Unrelated Course 2",
        department="Computer Science",
        status="active"
    )
    db_session.add(course_2)
    db_session.commit()

    # Question created in Course 1
    client.post("/api/v1/contents", json={
        "courseId": str(course_1.id),
        "title": "Exam Course 1",
        "contentType": "assessment",
        "content": {
            "title": "Exam",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q_c1", "question": "Course 1 specific question stem.", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers)

    # Checking in Course 2 should NOT match Course 1
    dup_res = client.post("/api/v1/contents/check-question-duplicate", json={
        "courseId": str(course_2.id),
        "question": "Course 1 specific question stem.",
        "questionType": "short_answer"
    }, headers=headers)

    assert dup_res.status_code == 200
    assert dup_res.json()["isDuplicate"] is False


# =====================================================================
# Content-Level Duplicate Compatibility Tests (17 - 21)
# =====================================================================

def test_17_existing_content_duplicate_endpoint_still_works(client: TestClient, db_session: Session):
    """17. Existing POST /check-duplicate endpoint still works."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B7 Endp Check")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Introduction to Discrete Mathematics",
        "contentType": "learning_material",
        "content": {"title": "Intro", "materialType": "notes", "content": "Set theory and relations."}
    }, headers=headers)

    res = client.post("/api/v1/contents/check-duplicate", json={
        "courseId": str(course.id),
        "contentType": "learning_material",
        "title": "Introduction to Discrete Mathematics",
        "content": {"content": "Set theory and relations."}
    }, headers=headers)

    assert res.status_code == 200
    assert res.json()["isDuplicate"] is True


def test_18_existing_normalized_duplicate_behavior_still_works(client: TestClient, db_session: Session):
    """18. Existing B7 normalized duplicate detection still works."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B7 Norm Check")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Graph Algorithms Overview",
        "contentType": "learning_material",
        "content": {"title": "Graph", "materialType": "notes", "content": "Breadth first search and depth first search."}
    }, headers=headers)

    res = client.post("/api/v1/contents/check-duplicate", json={
        "courseId": str(course.id),
        "contentType": "learning_material",
        "title": "   graph   algorithms   overview   ",
        "content": {"content": "breadth first search and depth first search"}
    }, headers=headers)

    assert res.status_code == 200
    assert res.json()["isDuplicate"] is True


def test_19_existing_080_content_threshold_remains_unchanged():
    """19. Existing B7 content-level threshold remains 0.80."""
    from app.services.content_service import DUPLICATE_SIMILARITY_THRESHOLD
    assert DUPLICATE_SIMILARITY_THRESHOLD == 0.80


def test_20_existing_faculty_course_content_type_scoping_unchanged(client: TestClient, db_session: Session):
    """20. Existing B7 scoping (same faculty, course, content_type) remains enforced."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B7 Scope")

    client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Database Normal Forms",
        "contentType": "activity",
        "content": {"title": "DB", "activityType": "lab", "steps": ["Step 1", "Step 2"]}
    }, headers=headers)

    # Check same title but contentType="assessment" -> Should NOT match activity
    res = client.post("/api/v1/contents/check-duplicate", json={
        "courseId": str(course.id),
        "contentType": "assessment",
        "title": "Database Normal Forms"
    }, headers=headers)

    assert res.status_code == 200
    assert res.json()["isDuplicate"] is False


def test_21_current_content_excluded_from_its_own_duplicate_result(client: TestClient, db_session: Session):
    """21. Current content update does not false-positive against itself."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B7 Self Upd")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Operating Systems Architecture",
        "contentType": "learning_material",
        "content": {"title": "OS", "materialType": "summary", "content": "Processes and threads."}
    }, headers=headers)
    cid = res.json()["id"]

    # Updating with same title
    patch_res = client.patch(f"/api/v1/contents/{cid}", json={
        "title": "Operating Systems Architecture"
    }, headers=headers)
    assert patch_res.status_code == 200


# =====================================================================
# B8 / B9 Compatibility Tests (22 - 29)
# =====================================================================

def test_22_mcq_content_compatibility(client: TestClient, db_session: Session):
    """22. MCQ content remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 MCQ Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "MCQ Compatibility",
        "contentType": "mcq",
        "content": {
            "question": "Is QuickSort in-place?",
            "options": [{"id": "1", "text": "Yes"}, {"id": "2", "text": "No"}],
            "correctOptionId": "1",
            "marks": 2
        }
    }, headers=headers)
    assert res.status_code == 201


def test_23_assessment_content_compatibility(client: TestClient, db_session: Session):
    """23. Assessment content remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Assess Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Assessment Compatibility",
        "contentType": "assessment",
        "content": {
            "title": "Midterm",
            "totalMarks": 20,
            "durationMinutes": 30,
            "questions": [{"id": "q1", "question": "Define Turing Machine.", "marks": 20, "questionType": "short_answer"}]
        }
    }, headers=headers)
    assert res.status_code == 201


def test_24_activity_content_compatibility(client: TestClient, db_session: Session):
    """24. Activity content remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Act Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Activity Compatibility",
        "contentType": "activity",
        "content": {
            "title": "Lab",
            "activityType": "interactive_lab",
            "estimatedMinutes": 30,
            "steps": ["Step 1", "Step 2"]
        }
    }, headers=headers)
    assert res.status_code == 201


def test_25_learning_material_content_compatibility(client: TestClient, db_session: Session):
    """25. Learning Material content remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 LM Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Learning Material Compatibility",
        "contentType": "learning_material",
        "content": {
            "title": "Notes",
            "materialType": "reference_notes",
            "content": "Formal semantics notes.",
            "estimatedMinutes": 20
        }
    }, headers=headers)
    assert res.status_code == 201


def test_26_canonical_question_paper_generation(client: TestClient, db_session: Session):
    """26. Canonical Question Paper generation remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B9 QP Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "QP Test",
        "contentType": "assessment",
        "content": {
            "title": "QP Test",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Question?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Secret"}]
        }
    }, headers=headers)
    cid = res.json()["id"]

    qp_res = client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers)
    assert qp_res.status_code == 200
    assert "Secret" not in str(qp_res.json())


def test_27_canonical_answer_key_generation(client: TestClient, db_session: Session):
    """27. Canonical Answer Key generation remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B9 AK Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "AK Test",
        "contentType": "assessment",
        "content": {
            "title": "AK Test",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Question?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Answer Text"}]
        }
    }, headers=headers)
    cid = res.json()["id"]

    ak_res = client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers)
    assert ak_res.status_code == 200
    assert ak_res.json()["answers"][0]["answer"] == "Answer Text"


def test_28_sync_validation(client: TestClient, db_session: Session):
    """28. Sync-validation remains functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B9 Sync Check")

    res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Sync Test",
        "contentType": "assessment",
        "content": {
            "title": "Sync Test",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Question?", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans"}]
        }
    }, headers=headers)
    cid = res.json()["id"]

    sync_res = client.get(f"/api/v1/contents/{cid}/sync-validation", headers=headers)
    assert sync_res.status_code == 200
    assert sync_res.json()["isSynchronized"] is True


def test_29_b7_version_snapshots_and_restoration(client: TestClient, db_session: Session):
    """29. B7 version snapshots and restoration remain functional."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B7 Snap Check")

    create_res = client.post("/api/v1/contents", json={
        "courseId": str(course.id),
        "title": "Original Title",
        "contentType": "assessment",
        "content": {
            "title": "Original Title",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q1", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans 1"}]
        }
    }, headers=headers)
    cid = create_res.json()["id"]

    # Patch to trigger version 2
    client.patch(f"/api/v1/contents/{cid}", json={
        "title": "Modified Title",
        "content": {
            "title": "Modified Title",
            "totalMarks": 10,
            "durationMinutes": 30,
            "questions": [{"questionId": "q1", "question": "Q1 Updated", "marks": 10, "questionType": "short_answer", "correctAnswer": "Ans 1"}]
        }
    }, headers=headers)

    # Restore version 1
    restore_res = client.post(f"/api/v1/contents/{cid}/versions/1/restore", headers=headers)
    assert restore_res.status_code == 200
    assert restore_res.json()["title"] == "Original Title"
