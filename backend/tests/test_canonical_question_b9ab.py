"""
B9-A + B9-B Focused Canonical Question & Answer Key Synchronization Backend Tests.
Tests canonical question models, question paper derivations, answer key derivations,
strict answer data exclusion from question papers, parity synchronization rules,
faculty ownership isolation, and backward compatibility with all B8 content types.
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
        institution_id="inst-b9",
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
        course_code=f"B9-{uuid.uuid4().hex[:4].upper()}",
        title="Theoretical Computer Science",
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
# Canonical Question Foundation (1 - 8)
# =====================================================================

def test_1_valid_mcq_canonical_question():
    """1. Valid MCQ canonical question."""
    q = CanonicalQuestion.model_validate({
        "questionId": "q_mcq_1",
        "question": "What is the time complexity of QuickSort average case?",
        "questionType": "mcq",
        "marks": 2,
        "options": [
            {"id": "A", "text": "O(N log N)"},
            {"id": "B", "text": "O(N^2)"},
            {"id": "C", "text": "O(log N)"}
        ],
        "correctOptionId": "A",
        "explanation": "Average case recurrence T(N) = 2T(N/2) + O(N) yields O(N log N)."
    })
    assert q.question_id == "q_mcq_1"
    assert q.correct_option_id == "A"
    assert len(q.options) == 3


def test_2_valid_short_answer_canonical_question():
    """2. Valid short-answer canonical question."""
    q = CanonicalQuestion.model_validate({
        "questionId": "q_sa_1",
        "question": "Define the P vs NP problem in one sentence.",
        "questionType": "short_answer",
        "marks": 5,
        "correctAnswer": "Determines whether every problem whose solution can be quickly verified can also be quickly solved."
    })
    assert q.question_id == "q_sa_1"
    assert q.question_type == "short_answer"
    assert q.correct_answer is not None


def test_3_valid_long_answer_canonical_question():
    """3. Valid long-answer canonical question."""
    q = CanonicalQuestion.model_validate({
        "questionId": "q_la_1",
        "question": "Explain Cook-Levin Theorem and prove Boolean Satisfiability is NP-complete.",
        "questionType": "long_answer",
        "marks": 15,
        "correctAnswer": "Model answer outlining polynomial-time reduction from any nondeterministic Turing machine tableau to SAT.",
        "explanation": "Reference rubric covers tableau construction, cell variables, and clauses."
    })
    assert q.question_id == "q_la_1"
    assert q.question_type == "long_answer"
    assert q.marks == 15


def test_4_duplicate_question_id_rejected():
    """4. Duplicate questionId rejected."""
    raw = [
        {"questionId": "dup_1", "question": "Q1?", "questionType": "short_answer", "marks": 2, "correctAnswer": "A1"},
        {"questionId": "dup_1", "question": "Q2?", "questionType": "short_answer", "marks": 3, "correctAnswer": "A2"}
    ]
    with pytest.raises(ValueError, match="Duplicate questionId"):
        validate_canonical_questions(raw)


def test_5_invalid_question_type_rejected():
    """5. Invalid questionType rejected."""
    with pytest.raises(ValueError, match="Invalid questionType"):
        CanonicalQuestion.model_validate({
            "questionId": "q_bad_type",
            "question": "Sample?",
            "questionType": "essay_random",
            "marks": 5
        })


def test_6_invalid_marks_rejected():
    """6. Invalid marks (<= 0) rejected."""
    with pytest.raises(ValueError, match="marks must be greater than 0"):
        CanonicalQuestion.model_validate({
            "questionId": "q_zero_marks",
            "question": "Sample?",
            "questionType": "short_answer",
            "marks": 0,
            "correctAnswer": "A"
        })


def test_7_invalid_mcq_options_rejected():
    """7. Invalid MCQ options (less than 2 or duplicate option IDs) rejected."""
    # Fewer than 2 options
    with pytest.raises(ValueError, match="at least 2 options"):
        CanonicalQuestion.model_validate({
            "questionId": "q_one_opt",
            "question": "Question?",
            "questionType": "mcq",
            "marks": 2,
            "options": [{"id": "1", "text": "Only Option"}],
            "correctOptionId": "1"
        })

    # Duplicate option IDs
    with pytest.raises(ValueError, match="unique option IDs"):
        CanonicalQuestion.model_validate({
            "questionId": "q_dup_opt",
            "question": "Question?",
            "questionType": "mcq",
            "marks": 2,
            "options": [
                {"id": "same", "text": "Option 1"},
                {"id": "same", "text": "Option 2"}
            ],
            "correctOptionId": "same"
        })


def test_8_invalid_correct_option_id_rejected():
    """8. Invalid correctOptionId (not in options list) rejected."""
    with pytest.raises(ValueError, match="does not match any option ID"):
        CanonicalQuestion.model_validate({
            "questionId": "q_bad_correct",
            "question": "Question?",
            "questionType": "mcq",
            "marks": 2,
            "options": [
                {"id": "A", "text": "Option A"},
                {"id": "B", "text": "Option B"}
            ],
            "correctOptionId": "C"
        })


# =====================================================================
# Canonical Answer & Parity Synchronization (9 - 11)
# =====================================================================

def test_9_valid_question_answer_pair():
    """9. Valid question + answer pair sharing same questionId."""
    q = CanonicalQuestion.model_validate({
        "questionId": "shared_q_1",
        "question": "Define NP-Hard.",
        "questionType": "short_answer",
        "marks": 5,
        "correctAnswer": "A problem to which any problem in NP can be reduced in polynomial time."
    })
    a = CanonicalAnswer.model_validate({
        "questionId": "shared_q_1",
        "answer": "A problem to which any problem in NP can be reduced in polynomial time.",
        "marks": 5
    })
    res = validate_question_answer_synchronization([q], [a])
    assert res.is_synchronized is True
    assert res.synchronized_question_ids == ["shared_q_1"]


def test_10_answer_referencing_nonexistent_question_id_rejected():
    """10. Answer referencing nonexistent questionId rejected."""
    q = CanonicalQuestion.model_validate({
        "questionId": "valid_q",
        "question": "Q?",
        "questionType": "short_answer",
        "marks": 5,
        "correctAnswer": "Ans"
    })
    orphaned_answer = CanonicalAnswer.model_validate({
        "questionId": "non_existent_id",
        "answer": "Ghost answer",
        "marks": 5
    })
    res = validate_question_answer_synchronization([q], [orphaned_answer])
    assert res.is_synchronized is False
    assert "non_existent_id" in res.orphaned_answer_question_ids


def test_11_question_answer_mismatch_rejected():
    """11. Question missing answer mismatch detected."""
    q1 = CanonicalQuestion.model_validate({
        "questionId": "q1",
        "question": "Q1?",
        "questionType": "short_answer",
        "marks": 2,
        "correctAnswer": "A1"
    })
    q2 = CanonicalQuestion.model_validate({
        "questionId": "q2",
        "question": "Q2?",
        "questionType": "short_answer",
        "marks": 2,
        "correctAnswer": "A2"
    })
    only_one_answer = [
        CanonicalAnswer.model_validate({"questionId": "q1", "answer": "A1", "marks": 2})
    ]
    res = validate_question_answer_synchronization([q1, q2], only_one_answer)
    assert res.is_synchronized is False
    assert "q2" in res.missing_answer_question_ids


# =====================================================================
# Question Paper Representation & Leakage Protection (12 - 16)
# =====================================================================

def test_12_question_paper_generated_successfully():
    """12. Question Paper representation generated successfully."""
    questions = [
        CanonicalQuestion.model_validate({
            "questionId": "qp_1",
            "question": "MCQ Question",
            "questionType": "mcq",
            "marks": 2,
            "options": [{"id": "1", "text": "Opt 1"}, {"id": "2", "text": "Opt 2"}],
            "correctOptionId": "1",
            "explanation": "Revealing explanation"
        }),
        CanonicalQuestion.model_validate({
            "questionId": "qp_2",
            "question": "Short Answer Question",
            "questionType": "short_answer",
            "marks": 5,
            "correctAnswer": "Confidential Answer",
            "explanation": "Confidential rationale"
        })
    ]
    paper_items = derive_question_paper_items(questions)
    assert len(paper_items) == 2
    assert paper_items[0].question_id == "qp_1"
    assert paper_items[1].question_id == "qp_2"


def test_13_question_paper_excludes_correct_option_id():
    """13. Question Paper excludes correctOptionId."""
    q = CanonicalQuestion.model_validate({
        "questionId": "leak_test_1",
        "question": "MCQ Question",
        "questionType": "mcq",
        "marks": 2,
        "options": [{"id": "A", "text": "Option A"}, {"id": "B", "text": "Option B"}],
        "correctOptionId": "A"
    })
    paper = derive_question_paper_items([q])[0]
    paper_dict = paper.model_dump(by_alias=True)
    assert "correctOptionId" not in paper_dict
    assert "correct_option_id" not in paper_dict


def test_14_question_paper_excludes_answer_text():
    """14. Question Paper excludes answer text and explanation."""
    q = CanonicalQuestion.model_validate({
        "questionId": "leak_test_2",
        "question": "Long Answer Question",
        "questionType": "long_answer",
        "marks": 10,
        "correctAnswer": "SECRET_MODEL_ANSWER",
        "explanation": "SECRET_EXPLANATION"
    })
    paper = derive_question_paper_items([q])[0]
    paper_dict = paper.model_dump(by_alias=True)
    assert "correctAnswer" not in paper_dict
    assert "answer" not in paper_dict
    assert "explanation" not in paper_dict
    assert "SECRET_MODEL_ANSWER" not in str(paper_dict)
    assert "SECRET_EXPLANATION" not in str(paper_dict)


def test_15_question_paper_preserves_question_order():
    """15. Question Paper preserves exact question ordering."""
    questions = [
        CanonicalQuestion.model_validate({"questionId": "ord_1", "question": "First", "questionType": "short_answer", "marks": 1, "correctAnswer": "A"}),
        CanonicalQuestion.model_validate({"questionId": "ord_2", "question": "Second", "questionType": "short_answer", "marks": 2, "correctAnswer": "B"}),
        CanonicalQuestion.model_validate({"questionId": "ord_3", "question": "Third", "questionType": "short_answer", "marks": 3, "correctAnswer": "C"})
    ]
    paper = derive_question_paper_items(questions)
    assert [p.order for p in paper] == [1, 2, 3]
    assert [p.question_id for p in paper] == ["ord_1", "ord_2", "ord_3"]


def test_16_question_paper_preserves_stable_question_id():
    """16. Question Paper preserves stable questionId."""
    q = CanonicalQuestion.model_validate({"questionId": "stable_uuid_999", "question": "Q?", "questionType": "short_answer", "marks": 5, "correctAnswer": "A"})
    paper = derive_question_paper_items([q])[0]
    assert paper.question_id == "stable_uuid_999"


# =====================================================================
# Answer Key Representation & Synchronized IDs (17 - 21)
# =====================================================================

def test_17_answer_key_generated_successfully():
    """17. Answer Key representation generated successfully."""
    questions = [
        CanonicalQuestion.model_validate({
            "questionId": "ak_1",
            "question": "Which sort is stable?",
            "questionType": "mcq",
            "marks": 2,
            "options": [{"id": "1", "text": "MergeSort"}, {"id": "2", "text": "HeapSort"}],
            "correctOptionId": "1"
        })
    ]
    keys = derive_answer_key_items(questions)
    assert len(keys) == 1
    assert keys[0].question_id == "ak_1"
    assert keys[0].question_number == 1


def test_18_answer_key_uses_same_question_ids():
    """18. Answer Key uses exact same questionIds as Question Paper."""
    questions = [
        CanonicalQuestion.model_validate({"questionId": "shared_alpha", "question": "Q1", "questionType": "short_answer", "marks": 2, "correctAnswer": "Ans1"}),
        CanonicalQuestion.model_validate({"questionId": "shared_beta", "question": "Q2", "questionType": "short_answer", "marks": 3, "correctAnswer": "Ans2"})
    ]
    paper = derive_question_paper_items(questions)
    keys = derive_answer_key_items(questions)

    assert [p.question_id for p in paper] == [k.question_id for k in keys] == ["shared_alpha", "shared_beta"]


def test_19_mcq_answer_key_contains_correct_option():
    """19. MCQ answer key contains the correct option."""
    q = CanonicalQuestion.model_validate({
        "questionId": "mcq_key_check",
        "question": "What is 2+2?",
        "questionType": "mcq",
        "marks": 1,
        "options": [{"id": "opt_a", "text": "4"}, {"id": "opt_b", "text": "5"}],
        "correctOptionId": "opt_a"
    })
    key = derive_answer_key_items([q])[0]
    assert key.correct_option_id == "opt_a"
    assert "opt_a" in key.answer


def test_20_short_answer_answer_key_contains_expected_answer():
    """20. Short-answer answer key contains expected answer."""
    q = CanonicalQuestion.model_validate({
        "questionId": "sa_key_check",
        "question": "Capital of France?",
        "questionType": "short_answer",
        "marks": 1,
        "correctAnswer": "Paris"
    })
    key = derive_answer_key_items([q])[0]
    assert key.answer == "Paris"


def test_21_long_answer_answer_key_contains_reference_answer():
    """21. Long-answer answer key contains reference answer."""
    q = CanonicalQuestion.model_validate({
        "questionId": "la_key_check",
        "question": "Explain TCP 3-way handshake.",
        "questionType": "long_answer",
        "marks": 10,
        "correctAnswer": "SYN -> SYN-ACK -> ACK connection establishment protocol."
    })
    key = derive_answer_key_items([q])[0]
    assert "SYN-ACK" in key.answer


# =====================================================================
# State Mutations & Parity Rules (22 - 25)
# =====================================================================

def test_22_reorder_does_not_change_question_ids():
    """22. Reordering questions does not change questionIds."""
    q1 = CanonicalQuestion.model_validate({"questionId": "id_1", "question": "Q1", "questionType": "short_answer", "marks": 1, "correctAnswer": "A1"})
    q2 = CanonicalQuestion.model_validate({"questionId": "id_2", "question": "Q2", "questionType": "short_answer", "marks": 2, "correctAnswer": "A2"})

    # Reordered
    reordered = [q2, q1]
    paper = derive_question_paper_items(reordered)
    keys = derive_answer_key_items(reordered)

    assert paper[0].question_id == "id_2"
    assert paper[1].question_id == "id_1"
    assert keys[0].question_id == "id_2"
    assert keys[1].question_id == "id_1"


def test_23_question_edit_does_not_change_question_id():
    """23. Question text edit does not change questionId."""
    q = CanonicalQuestion.model_validate({"questionId": "stable_q", "question": "Original text", "questionType": "short_answer", "marks": 2, "correctAnswer": "Ans"})
    q_edited = CanonicalQuestion.model_validate({"questionId": q.question_id, "question": "Edited text?", "questionType": "short_answer", "marks": 2, "correctAnswer": "Ans"})

    assert q_edited.question_id == q.question_id
    assert q_edited.question == "Edited text?"


def test_24_answer_edit_does_not_change_question_id():
    """24. Answer edit does not change questionId."""
    q = CanonicalQuestion.model_validate({"questionId": "stable_q", "question": "Q?", "questionType": "short_answer", "marks": 2, "correctAnswer": "Original Answer"})
    q_ans_edited = CanonicalQuestion.model_validate({"questionId": q.question_id, "question": q.question, "questionType": "short_answer", "marks": 2, "correctAnswer": "Revised Answer"})

    assert q_ans_edited.question_id == q.question_id
    assert q_ans_edited.correct_answer == "Revised Answer"


def test_25_removing_question_removes_its_answer():
    """25. Removing a question removes its answer from Answer Key output."""
    q1 = CanonicalQuestion.model_validate({"questionId": "keep_q", "question": "Q1", "questionType": "short_answer", "marks": 1, "correctAnswer": "A1"})
    q2 = CanonicalQuestion.model_validate({"questionId": "remove_q", "question": "Q2", "questionType": "short_answer", "marks": 2, "correctAnswer": "A2"})

    # Remove q2
    remaining = [q1]
    keys = derive_answer_key_items(remaining)

    assert len(keys) == 1
    assert keys[0].question_id == "keep_q"
    assert not any(k.question_id == "remove_q" for k in keys)


# =====================================================================
# API Endpoints & Faculty Ownership Isolation (26 - 27)
# =====================================================================

def test_26_faculty_ownership_isolation(client: TestClient, db_session: Session):
    """26. Faculty can access Question Paper and Answer Key for their own content."""
    fac, course, headers = _setup_faculty_and_course(db_session, "Owner B9")

    assessment_payload = {
        "courseId": str(course.id),
        "title": "Faculty Own Exam",
        "contentType": "assessment",
        "content": {
            "title": "Semester Final Exam",
            "totalMarks": 40,
            "durationMinutes": 60,
            "questions": [
                {
                    "questionId": "q_fac_1",
                    "question": "What is a deterministic finite automaton?",
                    "marks": 20,
                    "questionType": "short_answer",
                    "correctAnswer": "A 5-tuple (Q, Sigma, delta, q0, F) recognizing regular languages."
                },
                {
                    "questionId": "q_fac_2",
                    "question": "Which of these is context-free?",
                    "marks": 20,
                    "questionType": "mcq",
                    "options": [{"id": "1", "text": "a^n b^n"}, {"id": "2", "text": "a^n b^n c^n"}],
                    "correctOptionId": "1"
                }
            ]
        }
    }
    create_res = client.post("/api/v1/contents", json=assessment_payload, headers=headers)
    assert create_res.status_code == 201
    cid = create_res.json()["id"]

    # Access Question Paper
    qp_res = client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers)
    assert qp_res.status_code == 200
    qp_data = qp_res.json()
    assert qp_data["questionCount"] == 2
    assert qp_data["questions"][0]["questionId"] == "q_fac_1"
    # Ensure no answer leaked
    assert "correctAnswer" not in qp_data["questions"][0]

    # Access Answer Key
    ak_res = client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers)
    assert ak_res.status_code == 200
    ak_data = ak_res.json()
    assert ak_data["questionCount"] == 2
    assert ak_data["answers"][0]["questionId"] == "q_fac_1"
    assert "5-tuple" in ak_data["answers"][0]["answer"]


def test_27_cross_faculty_access_rejected(client: TestClient, db_session: Session):
    """27. Cross-faculty access to Question Paper and Answer Key rejected with 404."""
    fac_a, course_a, headers_a = _setup_faculty_and_course(db_session, "Faculty A B9")
    fac_b, course_b, headers_b = _setup_faculty_and_course(db_session, "Faculty B B9")

    assessment_payload = {
        "courseId": str(course_a.id),
        "title": "Private Exam A",
        "contentType": "assessment",
        "content": {
            "title": "Private Exam",
            "totalMarks": 20,
            "durationMinutes": 30,
            "questions": [
                {"id": "q1", "question": "Question A?", "marks": 20, "questionType": "short_answer", "correctAnswer": "Answer A"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=assessment_payload, headers=headers_a)
    assert res.status_code == 201
    cid = res.json()["id"]

    # Faculty B attempts to view Faculty A's question paper -> 404
    assert client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers_b).status_code == 404

    # Faculty B attempts to view Faculty A's answer key -> 404
    assert client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers_b).status_code == 404


# =====================================================================
# B8 Content Types Backward Compatibility (28 - 31)
# =====================================================================

def test_28_existing_b8_mcq_still_works(client: TestClient, db_session: Session):
    """28. Existing B8 MCQ still works and can produce Question Paper & Answer Key."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 MCQ Check")

    mcq_payload = {
        "courseId": str(course.id),
        "title": "Standalone MCQ",
        "contentType": "mcq",
        "content": {
            "question": "Which language is accepted by DFAs?",
            "options": [{"id": "1", "text": "Regular"}, {"id": "2", "text": "Context Sensitive"}],
            "correctOptionId": "1",
            "explanation": "DFAs recognize exactly the class of regular languages.",
            "marks": 2
        }
    }
    res = client.post("/api/v1/contents", json=mcq_payload, headers=headers)
    assert res.status_code == 201
    cid = res.json()["id"]

    # Derived Question Paper
    qp_res = client.get(f"/api/v1/contents/{cid}/question-paper", headers=headers)
    assert qp_res.status_code == 200
    assert qp_res.json()["questionCount"] == 1

    # Derived Answer Key
    ak_res = client.get(f"/api/v1/contents/{cid}/answer-key", headers=headers)
    assert ak_res.status_code == 200
    assert ak_res.json()["answers"][0]["correctOptionId"] == "1"


def test_29_existing_b8_assessment_still_works(client: TestClient, db_session: Session):
    """29. Existing B8 Assessment still works."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Assessment Check")

    payload = {
        "courseId": str(course.id),
        "title": "Standard B8 Assessment",
        "contentType": "assessment",
        "content": {
            "title": "B8 Assessment",
            "totalMarks": 50,
            "durationMinutes": 60,
            "questions": [
                {"id": "q1", "question": "Define Big-O notation.", "marks": 50, "questionType": "short_answer"}
            ]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "assessment"


def test_30_existing_b8_activity_still_works(client: TestClient, db_session: Session):
    """30. Existing B8 Activity still works."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 Activity Check")

    payload = {
        "courseId": str(course.id),
        "title": "Standard B8 Activity",
        "contentType": "activity",
        "content": {
            "title": "Turing Machine Simulator Lab",
            "activityType": "interactive_lab",
            "estimatedMinutes": 45,
            "steps": ["Step 1: Write transitions", "Step 2: Trace input tape"]
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "activity"


def test_31_existing_b8_learning_material_still_works(client: TestClient, db_session: Session):
    """31. Existing B8 Learning Material still works."""
    fac, course, headers = _setup_faculty_and_course(db_session, "B8 LM Check")

    payload = {
        "courseId": str(course.id),
        "title": "Standard B8 Learning Material",
        "contentType": "learning_material",
        "content": {
            "title": "Automata Theory Summary",
            "materialType": "summary",
            "content": "A summary of regular, context-free, and decidable languages.",
            "learningObjectives": ["Classify grammars according to Chomsky hierarchy"],
            "estimatedMinutes": 30
        }
    }
    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["contentType"] == "learning_material"
