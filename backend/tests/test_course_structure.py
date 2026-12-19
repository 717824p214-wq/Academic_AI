import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.models.course_unit import CourseUnit
from app.models.topic import Topic
from app.models.course_outcome import CourseOutcome
from app.models.course_reference import CourseReference
from app.models.course_resource import CourseResource
from app.services.course_service import course_service
from app.services.course_structure_service import course_structure_service
from app.schemas.course import CourseCreateRequest
from app.schemas.course_structure import (
    UnitCreateRequest,
    TopicCreateRequest,
    CourseOutcomeCreateRequest,
    CourseReferenceCreateRequest,
    CourseResourceCreateRequest,
)


def _create_faculty(db: Session, prefix: str = "struct") -> Faculty:
    uid = uuid.uuid4().hex[:6]
    faculty = Faculty(
        full_name=f"Prof. {prefix.title()} {uid}",
        institutional_email=f"{prefix}.{uid}@dit.edu",
        institution_id="inst-1",
        institution_name="Demo Institute of Technology",
        department="Computer Science & Engineering",
        designation="Professor",
        faculty_id=f"FAC-{uid}",
        password_hash=hash_password("SecurePassword@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(faculty)
    db.commit()
    db.refresh(faculty)
    return faculty


def _create_course(db: Session, faculty_id: uuid.UUID, code_prefix: str = "CS") -> Course:
    code = f"{code_prefix}{uuid.uuid4().hex[:4].upper()}"
    return course_service.create_course(
        db,
        faculty_id,
        CourseCreateRequest(
            courseCode=code,
            title=f"Curriculum Course {code}",
            department="Computer Science",
            credits=4,
        ),
    )


# =====================================================================
# Unit Tests (1 - 6)
# =====================================================================

def test_unit_crud_and_reorder(client: TestClient, db_session: Session):
    """1-6. Create, list, get, update, delete, and reorder course units."""
    faculty = _create_faculty(db_session, "unit")
    token = create_access_token(subject=str(faculty.id))
    course = _create_course(db_session, faculty.id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create Unit
    resp1 = client.post(
        f"/api/v1/courses/{course.id}/units",
        headers=headers,
        json={"title": "Unit 1: Stacks & Queues", "description": "LIFO and FIFO data structures."},
    )
    assert resp1.status_code == 201
    unit1_id = resp1.json()["id"]
    assert resp1.json()["unitNumber"] == 1
    assert resp1.json()["title"] == "Unit 1: Stacks & Queues"

    resp2 = client.post(
        f"/api/v1/courses/{course.id}/units",
        headers=headers,
        json={"title": "Unit 2: Trees & Graphs", "description": "Hierarchical structures."},
    )
    assert resp2.status_code == 201
    unit2_id = resp2.json()["id"]
    assert resp2.json()["unitNumber"] == 2

    # 2. List Units
    resp_list = client.get(f"/api/v1/courses/{course.id}/units", headers=headers)
    assert resp_list.status_code == 200
    assert len(resp_list.json()) == 2

    # 3. Get Unit
    resp_get = client.get(f"/api/v1/courses/{course.id}/units/{unit1_id}", headers=headers)
    assert resp_get.status_code == 200
    assert resp_get.json()["id"] == unit1_id

    # 4. Update Unit
    resp_update = client.put(
        f"/api/v1/courses/{course.id}/units/{unit1_id}",
        headers=headers,
        json={"title": "Unit 1: Linear Data Structures"},
    )
    assert resp_update.status_code == 200
    assert resp_update.json()["title"] == "Unit 1: Linear Data Structures"

    # 5. Reorder Units (swap unit 2 and unit 1)
    resp_reorder = client.post(
        f"/api/v1/courses/{course.id}/units/reorder",
        headers=headers,
        json={"unitIds": [unit2_id, unit1_id]},
    )
    assert resp_reorder.status_code == 200
    reordered = resp_reorder.json()
    assert reordered[0]["id"] == unit2_id
    assert reordered[0]["unitNumber"] == 1
    assert reordered[1]["id"] == unit1_id
    assert reordered[1]["unitNumber"] == 2

    # 6. Delete Unit
    resp_del = client.delete(f"/api/v1/courses/{course.id}/units/{unit2_id}", headers=headers)
    assert resp_del.status_code == 200
    assert resp_del.json()["success"] is True

    # Get after delete -> 404
    assert client.get(f"/api/v1/courses/{course.id}/units/{unit2_id}", headers=headers).status_code == 404


# =====================================================================
# Topic Tests (7 - 12)
# =====================================================================

def test_topic_crud_and_reorder(client: TestClient, db_session: Session):
    """7-12. Create, list, get, update, delete, and reorder topics within a unit."""
    faculty = _create_faculty(db_session, "topic")
    token = create_access_token(subject=str(faculty.id))
    course = _create_course(db_session, faculty.id)
    headers = {"Authorization": f"Bearer {token}"}

    unit = course_structure_service.create_unit(
        db_session, faculty.id, course.id, UnitCreateRequest(title="Unit 1: Algorithms")
    )

    # 7. Create Topic
    t_resp1 = client.post(
        f"/api/v1/courses/{course.id}/units/{unit.id}/topics",
        headers=headers,
        json={
            "title": "Topic 1: Asymptotic Analysis",
            "description": "Big O, Omega, Theta notations",
            "estimatedHours": 3.5,
            "learningObjectives": ["Calculate Big-O for recursive loops"],
        },
    )
    assert t_resp1.status_code == 201
    top1_id = t_resp1.json()["id"]
    assert t_resp1.json()["orderIndex"] == 1
    assert t_resp1.json()["estimatedHours"] == 3.5

    t_resp2 = client.post(
        f"/api/v1/courses/{course.id}/units/{unit.id}/topics",
        headers=headers,
        json={"title": "Topic 2: Divide and Conquer", "estimatedHours": 4.0},
    )
    assert t_resp2.status_code == 201
    top2_id = t_resp2.json()["id"]
    assert t_resp2.json()["orderIndex"] == 2

    # 8. List Topics
    list_resp = client.get(f"/api/v1/courses/{course.id}/units/{unit.id}/topics", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 2

    # 9. Get Topic
    get_resp = client.get(f"/api/v1/courses/{course.id}/units/{unit.id}/topics/{top1_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == top1_id

    # 10. Update Topic
    up_resp = client.put(
        f"/api/v1/courses/{course.id}/units/{unit.id}/topics/{top1_id}",
        headers=headers,
        json={"title": "Topic 1: Advanced Asymptotic Analysis", "estimatedHours": 5.0},
    )
    assert up_resp.status_code == 200
    assert up_resp.json()["title"] == "Topic 1: Advanced Asymptotic Analysis"
    assert up_resp.json()["estimatedHours"] == 5.0

    # 11. Reorder Topics
    reorder_resp = client.post(
        f"/api/v1/courses/{course.id}/units/{unit.id}/topics/reorder",
        headers=headers,
        json={"topicIds": [top2_id, top1_id]},
    )
    assert reorder_resp.status_code == 200
    reordered_topics = reorder_resp.json()
    assert reordered_topics[0]["id"] == top2_id
    assert reordered_topics[0]["orderIndex"] == 1
    assert reordered_topics[1]["id"] == top1_id
    assert reordered_topics[1]["orderIndex"] == 2

    # 12. Delete Topic
    del_resp = client.delete(f"/api/v1/courses/{course.id}/units/{unit.id}/topics/{top2_id}", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["success"] is True
    assert client.get(f"/api/v1/courses/{course.id}/units/{unit.id}/topics/{top2_id}", headers=headers).status_code == 404


# =====================================================================
# Outcome Tests & Bloom's Taxonomy (13 - 19)
# =====================================================================

def test_course_outcomes_and_bloom_validation(client: TestClient, db_session: Session):
    """13-19. Course outcomes CRUD, ordering, and Bloom taxonomy validation."""
    faculty = _create_faculty(db_session, "co")
    token = create_access_token(subject=str(faculty.id))
    course = _create_course(db_session, faculty.id)
    headers = {"Authorization": f"Bearer {token}"}

    # 13. Create Outcomes with Valid Bloom Levels
    valid_levels = ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"]
    created_ids = []
    for idx, level in enumerate(valid_levels, start=1):
        resp = client.post(
            f"/api/v1/courses/{course.id}/outcomes",
            headers=headers,
            json={
                "code": f"CO{idx}",
                "description": f"Outcome aligned with {level}",
                "bloomLevel": level,
            },
        )
        assert resp.status_code == 201
        assert resp.json()["bloomLevel"] == level
        created_ids.append(resp.json()["id"])

    # 18. Invalid Bloom Level Rejection
    bad_resp = client.post(
        f"/api/v1/courses/{course.id}/outcomes",
        headers=headers,
        json={
            "code": "CO99",
            "description": "Invalid bloom test",
            "bloomLevel": "MemorizeSuperHard",
        },
    )
    assert bad_resp.status_code == 422

    # 14. List Outcomes
    list_resp = client.get(f"/api/v1/courses/{course.id}/outcomes", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 6

    # 15. Get Outcome
    get_resp = client.get(f"/api/v1/courses/{course.id}/outcomes/{created_ids[0]}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["code"] == "CO1"

    # 16. Update Outcome
    up_resp = client.put(
        f"/api/v1/courses/{course.id}/outcomes/{created_ids[0]}",
        headers=headers,
        json={"bloomLevel": "Apply", "description": "Upgraded to Apply level."},
    )
    assert up_resp.status_code == 200
    assert up_resp.json()["bloomLevel"] == "Apply"

    # 19. Reorder Outcomes
    reversed_ids = list(reversed(created_ids))
    reorder_resp = client.post(
        f"/api/v1/courses/{course.id}/outcomes/reorder",
        headers=headers,
        json={"outcomeIds": reversed_ids},
    )
    assert reorder_resp.status_code == 200
    assert reorder_resp.json()[0]["id"] == reversed_ids[0]
    assert reorder_resp.json()[0]["orderIndex"] == 1

    # 17. Delete Outcome
    del_resp = client.delete(f"/api/v1/courses/{course.id}/outcomes/{created_ids[-1]}", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["success"] is True


# =====================================================================
# Reference Tests (20 - 24)
# =====================================================================

def test_course_references_crud_and_reorder(client: TestClient, db_session: Session):
    """20-24. References create, list, get, update, delete, and reorder."""
    faculty = _create_faculty(db_session, "ref")
    token = create_access_token(subject=str(faculty.id))
    course = _create_course(db_session, faculty.id)
    headers = {"Authorization": f"Bearer {token}"}

    # 20. Create Reference
    resp1 = client.post(
        f"/api/v1/courses/{course.id}/references",
        headers=headers,
        json={
            "title": "Introduction to Algorithms",
            "author": "Cormen, Leiserson, Rivest, Stein",
            "type": "book",
            "publisher": "MIT Press",
            "year": 2022,
            "edition": "4th Edition",
            "isbn": "978-0262046305",
        },
    )
    assert resp1.status_code == 201
    ref1_id = resp1.json()["id"]
    assert resp1.json()["author"] == "Cormen, Leiserson, Rivest, Stein"

    resp2 = client.post(
        f"/api/v1/courses/{course.id}/references",
        headers=headers,
        json={"title": "Algorithm Design Manual", "author": "Skiena", "type": "book"},
    )
    assert resp2.status_code == 201
    ref2_id = resp2.json()["id"]

    # 21. List References
    list_resp = client.get(f"/api/v1/courses/{course.id}/references", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 2

    # 22. Get Reference
    get_resp = client.get(f"/api/v1/courses/{course.id}/references/{ref1_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["isbn"] == "978-0262046305"

    # 23. Update Reference
    up_resp = client.put(
        f"/api/v1/courses/{course.id}/references/{ref1_id}",
        headers=headers,
        json={"edition": "4th Edition (International)"},
    )
    assert up_resp.status_code == 200
    assert up_resp.json()["edition"] == "4th Edition (International)"

    # Reorder
    reorder_resp = client.post(
        f"/api/v1/courses/{course.id}/references/reorder",
        headers=headers,
        json={"referenceIds": [ref2_id, ref1_id]},
    )
    assert reorder_resp.status_code == 200
    assert reorder_resp.json()[0]["id"] == ref2_id
    assert reorder_resp.json()[0]["orderIndex"] == 1

    # 24. Delete Reference
    assert client.delete(f"/api/v1/courses/{course.id}/references/{ref2_id}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/courses/{course.id}/references/{ref2_id}", headers=headers).status_code == 404


# =====================================================================
# Resource Tests (25 - 29)
# =====================================================================

def test_course_resources_crud_and_reorder(client: TestClient, db_session: Session):
    """25-29. Resources create, list, get, update, delete, and reorder."""
    faculty = _create_faculty(db_session, "res")
    token = create_access_token(subject=str(faculty.id))
    course = _create_course(db_session, faculty.id)
    headers = {"Authorization": f"Bearer {token}"}

    # 25. Create Resource
    resp1 = client.post(
        f"/api/v1/courses/{course.id}/resources",
        headers=headers,
        json={
            "title": "Visualgo Interactive Algorithm Visualizer",
            "type": "website",
            "url": "https://visualgo.net",
            "description": "Visualizing data structures and algorithms through animation.",
        },
    )
    assert resp1.status_code == 201
    res1_id = resp1.json()["id"]

    resp2 = client.post(
        f"/api/v1/courses/{course.id}/resources",
        headers=headers,
        json={
            "title": "Lecture Notes PDF Archive",
            "type": "document",
            "url": "https://faculty.institution.edu/notes.pdf",
        },
    )
    assert resp2.status_code == 201
    res2_id = resp2.json()["id"]

    # 26. List Resources
    list_resp = client.get(f"/api/v1/courses/{course.id}/resources", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 2

    # 27. Get Resource
    get_resp = client.get(f"/api/v1/courses/{course.id}/resources/{res1_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["url"] == "https://visualgo.net"

    # 28. Update Resource
    up_resp = client.put(
        f"/api/v1/courses/{course.id}/resources/{res1_id}",
        headers=headers,
        json={"title": "VisuAlgo Official Portal"},
    )
    assert up_resp.status_code == 200
    assert up_resp.json()["title"] == "VisuAlgo Official Portal"

    # Reorder
    reorder_resp = client.post(
        f"/api/v1/courses/{course.id}/resources/reorder",
        headers=headers,
        json={"resourceIds": [res2_id, res1_id]},
    )
    assert reorder_resp.status_code == 200
    assert reorder_resp.json()[0]["id"] == res2_id

    # 29. Delete Resource
    assert client.delete(f"/api/v1/courses/{course.id}/resources/{res2_id}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/courses/{course.id}/resources/{res2_id}", headers=headers).status_code == 404


# =====================================================================
# Strict Ownership Isolation Tests (30 - 40)
# =====================================================================

def test_cross_user_b5_isolation(client: TestClient, db_session: Session):
    """30-40. Strict isolation: Faculty A cannot access, mutate, or delete Faculty B's B5 records."""
    faculty_a = _create_faculty(db_session, "iso.a")
    faculty_b = _create_faculty(db_session, "iso.b")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    course_b = _create_course(db_session, faculty_b.id, "B")

    unit_b = course_structure_service.create_unit(
        db_session, faculty_b.id, course_b.id, UnitCreateRequest(title="Unit B")
    )
    topic_b = course_structure_service.create_topic(
        db_session, faculty_b.id, course_b.id, unit_b.id, TopicCreateRequest(title="Topic B")
    )
    outcome_b = course_structure_service.create_outcome(
        db_session, faculty_b.id, course_b.id, CourseOutcomeCreateRequest(description="Outcome B")
    )
    ref_b = course_structure_service.create_reference(
        db_session, faculty_b.id, course_b.id, CourseReferenceCreateRequest(title="Ref B")
    )
    res_b = course_structure_service.create_resource(
        db_session, faculty_b.id, course_b.id, CourseResourceCreateRequest(title="Resource B")
    )

    # 30-32: Faculty A cannot read, modify, or delete Faculty B's units
    assert client.get(f"/api/v1/courses/{course_b.id}/units", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}", headers=headers_a).status_code == 404
    assert client.put(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}", headers=headers_a, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}", headers=headers_a).status_code == 404

    # 33-34: Faculty A cannot access or modify Faculty B's topics
    assert client.get(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}/topics", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}/topics/{topic_b.id}", headers=headers_a).status_code == 404
    assert client.put(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}/topics/{topic_b.id}", headers=headers_a, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/courses/{course_b.id}/units/{unit_b.id}/topics/{topic_b.id}", headers=headers_a).status_code == 404

    # 35-36: Faculty A cannot access or modify Faculty B's outcomes
    assert client.get(f"/api/v1/courses/{course_b.id}/outcomes", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/courses/{course_b.id}/outcomes/{outcome_b.id}", headers=headers_a).status_code == 404
    assert client.put(f"/api/v1/courses/{course_b.id}/outcomes/{outcome_b.id}", headers=headers_a, json={"description": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/courses/{course_b.id}/outcomes/{outcome_b.id}", headers=headers_a).status_code == 404

    # 37-38: Faculty A cannot access or modify Faculty B's references
    assert client.get(f"/api/v1/courses/{course_b.id}/references", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/courses/{course_b.id}/references/{ref_b.id}", headers=headers_a).status_code == 404
    assert client.put(f"/api/v1/courses/{course_b.id}/references/{ref_b.id}", headers=headers_a, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/courses/{course_b.id}/references/{ref_b.id}", headers=headers_a).status_code == 404

    # 39-40: Faculty A cannot access or modify Faculty B's resources
    assert client.get(f"/api/v1/courses/{course_b.id}/resources", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/courses/{course_b.id}/resources/{res_b.id}", headers=headers_a).status_code == 404
    assert client.put(f"/api/v1/courses/{course_b.id}/resources/{res_b.id}", headers=headers_a, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/courses/{course_b.id}/resources/{res_b.id}", headers=headers_a).status_code == 404


# =====================================================================
# Nested Ownership & Foreign ID Rejection (41 - 46)
# =====================================================================

def test_nested_ownership_and_foreign_ids(client: TestClient, db_session: Session):
    """41-46. Verify cross-unit topic access rejection, foreign ID rejection, and reorder validation."""
    faculty = _create_faculty(db_session, "nest")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    course1 = _create_course(db_session, faculty.id, "N1")
    course2 = _create_course(db_session, faculty.id, "N2")

    unit1 = course_structure_service.create_unit(db_session, faculty.id, course1.id, UnitCreateRequest(title="Unit 1"))
    unit2 = course_structure_service.create_unit(db_session, faculty.id, course2.id, UnitCreateRequest(title="Unit 2"))

    topic1 = course_structure_service.create_topic(
        db_session, faculty.id, course1.id, unit1.id, TopicCreateRequest(title="Topic 1")
    )

    # 41-42: Cannot access Topic 1 through Unit 2 (even in same faculty)
    resp_cross = client.get(f"/api/v1/courses/{course2.id}/units/{unit2.id}/topics/{topic1.id}", headers=headers)
    assert resp_cross.status_code == 404

    # 46. Reorder payload with foreign or incomplete IDs is rejected with 400
    fake_id = str(uuid.uuid4())
    reorder_bad = client.post(
        f"/api/v1/courses/{course1.id}/units/reorder",
        headers=headers,
        json={"unitIds": [str(unit1.id), fake_id]},
    )
    assert reorder_bad.status_code == 400


# =====================================================================
# Course Detail Integration & Cascade Deletion (47 - 50)
# =====================================================================

def test_course_detail_integration_and_cascade_delete(client: TestClient, db_session: Session):
    """47-49. Course detail returns populated B5 structure, and course deletion cascades cleanly."""
    faculty = _create_faculty(db_session, "integ")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    course = _create_course(db_session, faculty.id, "INT")

    # Add components
    unit = course_structure_service.create_unit(
        db_session, faculty.id, course.id, UnitCreateRequest(title="Integration Unit")
    )
    topic = course_structure_service.create_topic(
        db_session, faculty.id, course.id, unit.id, TopicCreateRequest(title="Integration Topic")
    )
    outcome = course_structure_service.create_outcome(
        db_session, faculty.id, course.id, CourseOutcomeCreateRequest(description="Integration Outcome", bloomLevel="Analyze")
    )
    ref = course_structure_service.create_reference(
        db_session, faculty.id, course.id, CourseReferenceCreateRequest(title="Integration Reference")
    )
    res = course_structure_service.create_resource(
        db_session, faculty.id, course.id, CourseResourceCreateRequest(title="Integration Resource")
    )

    # 47. Course detail returns populated B5 structure
    detail_resp = client.get(f"/api/v1/courses/{course.id}", headers=headers)
    assert detail_resp.status_code == 200
    data = detail_resp.json()

    assert len(data["units"]) == 1
    assert data["units"][0]["title"] == "Integration Unit"
    assert len(data["units"][0]["topics"]) == 1
    assert data["units"][0]["topics"][0]["title"] == "Integration Topic"
    assert len(data["courseOutcomes"]) == 1
    assert data["courseOutcomes"][0]["bloomLevel"] == "Analyze"
    assert len(data["references"]) == 1
    assert data["references"][0]["title"] == "Integration Reference"
    assert len(data["customResources"]) == 1
    assert data["customResources"][0]["title"] == "Integration Resource"

    # 48. Deleting course permanently removes all B5 child records without orphans
    del_resp = client.delete(f"/api/v1/courses/{course.id}", headers=headers)
    assert del_resp.status_code == 200

    # Direct database checks: all child records deleted
    db_session.expire_all()
    assert db_session.get(CourseUnit, unit.id) is None
    assert db_session.get(Topic, topic.id) is None
    assert db_session.get(CourseOutcome, outcome.id) is None
    assert db_session.get(CourseReference, ref.id) is None
    assert db_session.get(CourseResource, res.id) is None


def test_unauthenticated_b5_endpoints_rejected(client: TestClient):
    """50. Unauthenticated B5 endpoints return 401 Unauthorized."""
    cid = uuid.uuid4()
    uid = uuid.uuid4()
    assert client.get(f"/api/v1/courses/{cid}/units").status_code == 401
    assert client.post(f"/api/v1/courses/{cid}/units", json={"title": "Test"}).status_code == 401
    assert client.get(f"/api/v1/courses/{cid}/units/{uid}/topics").status_code == 401
    assert client.get(f"/api/v1/courses/{cid}/outcomes").status_code == 401
    assert client.get(f"/api/v1/courses/{cid}/references").status_code == 401
    assert client.get(f"/api/v1/courses/{cid}/resources").status_code == 401
