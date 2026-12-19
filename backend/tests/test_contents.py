import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.models.content import Content
from app.schemas.content import ContentCreate, ContentUpdate
from app.services.content_service import content_service


def _create_faculty(db: Session, email: str, name: str) -> Faculty:
    fac = Faculty(
        full_name=name,
        institutional_email=email,
        institution_id="inst-1",
        password_hash=hash_password("Pass@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(fac)
    db.commit()
    db.refresh(fac)
    return fac


def _create_course(db: Session, faculty_id: uuid.UUID, code: str, title: str) -> Course:
    c = Course(
        faculty_id=faculty_id,
        course_code=code,
        title=title,
        department="Computer Science",
        status="active",
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


# =====================================================================
# B7-B Focused Backend Tests
# =====================================================================

def test_create_content(client: TestClient, db_session: Session):
    """
    1. Create: Verifies POST /api/v1/contents creates academic content record,
    sets default status 'draft', generates UUID id, and saves metadata.
    """
    faculty = _create_faculty(db_session, "creator@univ.edu", "Prof. Creator")
    course = _create_course(db_session, faculty.id, "CS101", "Introduction to Computing")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    payload = {
        "courseId": str(course.id),
        "title": "Module 1 Fundamentals Quiz",
        "contentType": "mcq",
        "status": "draft",
        "description": "Weekly quiz on variables and loops",
        "difficulty": "medium",
        "bloomLevel": "Apply",
        "language": "English",
        "questionCount": 5,
        "generationConfig": {"temperature": 0.7, "model": "gemini-2.5"},
        "content": {
            "questions": [
                {"id": "q1", "text": "What is Python?", "type": "multiple_choice"}
            ]
        },
    }

    response = client.post("/api/v1/contents", json=payload, headers=headers)
    assert response.status_code == 201
    data = response.json()

    assert data["id"] is not None
    assert data["facultyId"] == str(faculty.id)
    assert data["courseId"] == str(course.id)
    assert data["title"] == "Module 1 Fundamentals Quiz"
    assert data["contentType"] == "mcq"
    assert data["status"] == "draft"
    assert data["questionCount"] == 5
    assert data["versionNumber"] == 1


def test_list_contents(client: TestClient, db_session: Session):
    """
    2. List: Verifies GET /api/v1/contents returns authenticated faculty member's content.
    """
    faculty = _create_faculty(db_session, "lister@univ.edu", "Prof. Lister")
    course = _create_course(db_session, faculty.id, "CS102", "Data Structures")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    # Create two items
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Trees & Graphs MCQ", "contentType": "mcq"},
        headers=headers,
    )
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Midterm Assessment", "contentType": "assessment"},
        headers=headers,
    )

    response = client.get("/api/v1/contents", headers=headers)
    assert response.status_code == 200
    res_json = response.json()
    assert res_json["total"] >= 2
    assert len(res_json["items"]) >= 2
    assert all(item["facultyId"] == str(faculty.id) for item in res_json["items"])


def test_detail_content(client: TestClient, db_session: Session):
    """
    3. Detail: Verifies GET /api/v1/contents/{content_id} retrieves a single content record,
    and returns 404 for invalid UUID or non-existent record.
    """
    faculty = _create_faculty(db_session, "detailer@univ.edu", "Prof. Detailer")
    course = _create_course(db_session, faculty.id, "CS103", "Algorithms")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Sorting Algorithms Lab Activity",
            "contentType": "activity",
            "description": "Hands-on quicksort trace",
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Valid detail
    response = client.get(f"/api/v1/contents/{content_id}", headers=headers)
    assert response.status_code == 200
    assert response.json()["id"] == content_id
    assert response.json()["title"] == "Sorting Algorithms Lab Activity"

    # Non-existent UUID
    fake_id = str(uuid.uuid4())
    assert client.get(f"/api/v1/contents/{fake_id}", headers=headers).status_code == 404

    # Invalid UUID format
    assert client.get("/api/v1/contents/not-a-uuid", headers=headers).status_code == 404


def test_update_content(client: TestClient, db_session: Session):
    """
    4. Update: Verifies PATCH /api/v1/contents/{content_id} updates metadata and data.
    """
    faculty = _create_faculty(db_session, "updater@univ.edu", "Prof. Updater")
    course = _create_course(db_session, faculty.id, "CS104", "Operating Systems")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Draft Concurrency Notes",
            "contentType": "learning_material",
            "status": "draft",
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]

    patch_payload = {
        "title": "Finalized Concurrency Notes",
        "status": "approved",
        "difficulty": "hard",
        "content": {"sections": [{"title": "Deadlocks", "body": "Four Coffman conditions"}]},
    }
    patch_res = client.patch(f"/api/v1/contents/{content_id}", json=patch_payload, headers=headers)
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["title"] == "Finalized Concurrency Notes"
    assert updated["status"] == "approved"
    assert updated["difficulty"] == "hard"
    assert updated["content"]["sections"][0]["title"] == "Deadlocks"


def test_delete_content(client: TestClient, db_session: Session):
    """
    5. Delete: Verifies DELETE /api/v1/contents/{content_id} deletes content record,
    and subsequent GET returns 404.
    """
    faculty = _create_faculty(db_session, "deleter@univ.edu", "Prof. Deleter")
    course = _create_course(db_session, faculty.id, "CS105", "Computer Networks")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "TCP Handshake Quiz", "contentType": "mcq"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Delete
    del_res = client.delete(f"/api/v1/contents/{content_id}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["success"] is True

    # Confirm 404
    assert client.get(f"/api/v1/contents/{content_id}", headers=headers).status_code == 404


def test_faculty_ownership(client: TestClient, db_session: Session):
    """
    6. Faculty Ownership: Verifies client-supplied faculty_id is never trusted,
    and content is strictly assigned to authenticated faculty.
    """
    faculty = _create_faculty(db_session, "owner@univ.edu", "Prof. Owner")
    course = _create_course(db_session, faculty.id, "CS106", "Database Systems")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    spoofed_faculty_id = str(uuid.uuid4())
    payload = {
        "courseId": str(course.id),
        "title": "SQL Basics",
        "contentType": "mcq",
        "facultyId": spoofed_faculty_id,  # client attempt to spoof faculty_id
    }

    res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert res.status_code == 201
    # Verify the real authenticated faculty id is used, NOT the spoofed one
    assert res.json()["facultyId"] == str(faculty.id)
    assert res.json()["facultyId"] != spoofed_faculty_id


def test_cross_faculty_access(client: TestClient, db_session: Session):
    """
    7. Cross-Faculty Access: Verifies Faculty B cannot read, update, or delete Faculty A's content (404).
    """
    faculty_a = _create_faculty(db_session, "faculty_a@univ.edu", "Faculty A")
    faculty_b = _create_faculty(db_session, "faculty_b@univ.edu", "Faculty B")

    course_a = _create_course(db_session, faculty_a.id, "CS201", "Security A")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Faculty A creates content
    r = client.post(
        "/api/v1/contents",
        json={"courseId": str(course_a.id), "title": "Faculty A Exam", "contentType": "assessment"},
        headers=headers_a,
    )
    content_id = r.json()["id"]

    # Faculty B attempts GET -> 404
    assert client.get(f"/api/v1/contents/{content_id}", headers=headers_b).status_code == 404

    # Faculty B attempts PATCH -> 404
    assert client.patch(
        f"/api/v1/contents/{content_id}",
        json={"title": "Unauthorized Edit"},
        headers=headers_b,
    ).status_code == 404

    # Faculty B attempts DELETE -> 404
    assert client.delete(f"/api/v1/contents/{content_id}", headers=headers_b).status_code == 404

    # Faculty B list does not contain Faculty A's content
    list_b = client.get("/api/v1/contents", headers=headers_b).json()
    assert all(c["id"] != content_id for c in list_b["items"])


def test_cross_faculty_course_protection(client: TestClient, db_session: Session):
    """
    8. Cross-Faculty Course Protection: Verifies Faculty A cannot create content for Faculty B's course (rejected with 404).
    """
    faculty_a = _create_faculty(db_session, "fac_alpha@univ.edu", "Faculty Alpha")
    faculty_b = _create_faculty(db_session, "fac_beta@univ.edu", "Faculty Beta")

    course_b = _create_course(db_session, faculty_b.id, "CS301", "Faculty B Course")

    token_a = create_access_token(subject=str(faculty_a.id))
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # Faculty A attempts to attach content to Faculty B's course
    r = client.post(
        "/api/v1/contents",
        json={"courseId": str(course_b.id), "title": "Intruder Content", "contentType": "mcq"},
        headers=headers_a,
    )
    assert r.status_code == 404


def test_jsonb_persistence(client: TestClient, db_session: Session):
    """
    9. JSONB Persistence: Verifies generation_config and content_data JSONB structures
    persist and retrieve properly with nested structures, types, arrays, and keys.
    """
    faculty = _create_faculty(db_session, "jsonb@univ.edu", "Prof. JSONB")
    course = _create_course(db_session, faculty.id, "CS401", "AI Systems")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    gen_config = {
        "model": "gemini-2.5",
        "temperature": 0.85,
        "seed": 42,
        "targetBloom": ["Apply", "Analyze"],
        "metadata": {"nestedKey": True, "counts": [1, 2, 3]},
    }
    content_data = {
        "questions": [
            {
                "id": "q1",
                "question": "Explain attention mechanism?",
                "options": ["Query-Key-Value", "Convolution", "Recurrence"],
                "correctIndex": 0,
                "scoreWeight": 2.5,
            }
        ],
        "rubric": {"clarity": 5, "depth": 5},
    }

    res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Transformer Attention Assessment",
            "contentType": "assessment",
            "generationConfig": gen_config,
            "content": content_data,
        },
        headers=headers,
    )
    assert res.status_code == 201
    content_id = res.json()["id"]

    # Retrieve and verify exact JSONB structure
    detail_res = client.get(f"/api/v1/contents/{content_id}", headers=headers)
    assert detail_res.status_code == 200
    retrieved = detail_res.json()
    assert retrieved["generationConfig"] == gen_config
    assert retrieved["content"] == content_data


def test_filters_and_pagination(client: TestClient, db_session: Session):
    """
    10. Filters & Pagination: Verifies filtering by course_id, content_type, status,
    and pagination controls (page, pageSize).
    """
    faculty = _create_faculty(db_session, "filterpage@univ.edu", "Prof. FilterPage")
    course1 = _create_course(db_session, faculty.id, "FP101", "Filter Course 1")
    course2 = _create_course(db_session, faculty.id, "FP102", "Filter Course 2")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    # Item 1: Course 1, MCQ, draft
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course1.id), "title": "Item 1", "contentType": "mcq", "status": "draft"},
        headers=headers,
    )
    # Item 2: Course 1, assessment, generated
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course1.id), "title": "Item 2", "contentType": "assessment", "status": "generated"},
        headers=headers,
    )
    # Item 3: Course 2, activity, approved
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course2.id), "title": "Item 3", "contentType": "activity", "status": "approved"},
        headers=headers,
    )
    # Item 4: Course 1, mcq, approved
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course1.id), "title": "Item 4", "contentType": "mcq", "status": "approved"},
        headers=headers,
    )

    # Filter by courseId
    r_c1 = client.get(f"/api/v1/contents?courseId={course1.id}", headers=headers)
    assert r_c1.status_code == 200
    assert r_c1.json()["total"] == 3

    # Filter by contentType
    r_mcq = client.get("/api/v1/contents?contentType=mcq", headers=headers)
    assert r_mcq.status_code == 200
    assert r_mcq.json()["total"] == 2
    assert all(i["contentType"] == "mcq" for i in r_mcq.json()["items"])

    # Filter by status
    r_app = client.get("/api/v1/contents?status=approved", headers=headers)
    assert r_app.status_code == 200
    assert r_app.json()["total"] == 2
    assert all(i["status"] == "approved" for i in r_app.json()["items"])

    # Combined filter: courseId=course1 & status=approved
    r_combo = client.get(f"/api/v1/contents?courseId={course1.id}&status=approved", headers=headers)
    assert r_combo.status_code == 200
    assert r_combo.json()["total"] == 1
    assert r_combo.json()["items"][0]["title"] == "Item 4"

    # Pagination: pageSize=2, page=1
    r_p1 = client.get("/api/v1/contents?pageSize=2&page=1", headers=headers)
    assert r_p1.status_code == 200
    assert len(r_p1.json()["items"]) == 2
    assert r_p1.json()["pagination"]["page"] == 1
    assert r_p1.json()["pagination"]["pageSize"] == 2
    assert r_p1.json()["pagination"]["hasNext"] is True

    # Pagination: pageSize=2, page=2
    r_p2 = client.get("/api/v1/contents?pageSize=2&page=2", headers=headers)
    assert r_p2.status_code == 200
    assert len(r_p2.json()["items"]) == 2
    assert r_p2.json()["pagination"]["page"] == 2
    assert r_p2.json()["pagination"]["hasPrev"] is True


# =====================================================================
# B7-C Search, Multi-Filter & Sorting Focused Tests
# =====================================================================

def test_search_title(client: TestClient, db_session: Session):
    """
    1. Title search: Verifies case-insensitive search matching against content title.
    """
    faculty = _create_faculty(db_session, "search_title@univ.edu", "Prof. Search Title")
    course = _create_course(db_session, faculty.id, "ST101", "Search Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Advanced Dynamic Programming Lab", "contentType": "activity"},
        headers=headers,
    )
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Basic Sorting Techniques", "contentType": "mcq"},
        headers=headers,
    )

    # Case-insensitive title match: 'dynamic'
    res = client.get("/api/v1/contents?search=dYnAmIc", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert "Dynamic Programming" in data["items"][0]["title"]


def test_search_description(client: TestClient, db_session: Session):
    """
    2. Description search: Verifies case-insensitive search matching against content description.
    """
    faculty = _create_faculty(db_session, "search_desc@univ.edu", "Prof. Search Desc")
    course = _create_course(db_session, faculty.id, "SD101", "Description Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Module 3 Problem Set",
            "contentType": "assessment",
            "description": "Comprehensive exercises covering Dijkstra and Bellman-Ford shortest paths",
        },
        headers=headers,
    )
    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Module 4 Reading",
            "contentType": "learning_material",
            "description": "Introduction to graph coloring heuristics",
        },
        headers=headers,
    )

    # Search term in description: 'shortest paths'
    res = client.get("/api/v1/contents?search=sHoRtEsT+pAtHs", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["items"][0]["title"] == "Module 3 Problem Set"


def test_new_filters_individually(client: TestClient, db_session: Session):
    """
    3. Each new filter: Verifies difficulty, bloom_level, and language individual filters.
    """
    faculty = _create_faculty(db_session, "filters_ind@univ.edu", "Prof. Filters Ind")
    course = _create_course(db_session, faculty.id, "FI101", "Filter Ind Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Item A",
            "contentType": "mcq",
            "difficulty": "hard",
            "bloomLevel": "Evaluate",
            "language": "Tamil",
        },
        headers=headers,
    )
    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Item B",
            "contentType": "mcq",
            "difficulty": "easy",
            "bloomLevel": "Remember",
            "language": "English",
        },
        headers=headers,
    )

    # Difficulty filter
    r_diff = client.get("/api/v1/contents?difficulty=hard", headers=headers)
    assert r_diff.status_code == 200
    assert r_diff.json()["total"] == 1
    assert r_diff.json()["items"][0]["difficulty"] == "hard"

    # Bloom level filter
    r_bloom = client.get("/api/v1/contents?bloomLevel=Evaluate", headers=headers)
    assert r_bloom.status_code == 200
    assert r_bloom.json()["total"] == 1
    assert r_bloom.json()["items"][0]["bloomLevel"] == "Evaluate"

    # Language filter
    r_lang = client.get("/api/v1/contents?language=Tamil", headers=headers)
    assert r_lang.status_code == 200
    assert r_lang.json()["total"] == 1
    assert r_lang.json()["items"][0]["language"] == "Tamil"


def test_combined_filters(client: TestClient, db_session: Session):
    """
    4. Combined filters: Verifies simultaneous search + course_id + content_type + status + difficulty + bloom_level + language.
    """
    faculty = _create_faculty(db_session, "combo@univ.edu", "Prof. Combo Filters")
    course1 = _create_course(db_session, faculty.id, "CB101", "Combo Course 1")
    course2 = _create_course(db_session, faculty.id, "CB102", "Combo Course 2")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    # Match target
    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course1.id),
            "title": "Distributed Consensus Raft Quiz",
            "contentType": "mcq",
            "status": "approved",
            "difficulty": "hard",
            "bloomLevel": "Analyze",
            "language": "English",
            "description": "Leader election and log replication",
        },
        headers=headers,
    )
    # Distractor 1 (different course)
    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course2.id),
            "title": "Distributed Consensus Paxos Quiz",
            "contentType": "mcq",
            "status": "approved",
            "difficulty": "hard",
            "bloomLevel": "Analyze",
            "language": "English",
        },
        headers=headers,
    )
    # Distractor 2 (different status)
    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course1.id),
            "title": "Distributed Consensus 2PC",
            "contentType": "mcq",
            "status": "draft",
            "difficulty": "hard",
            "bloomLevel": "Analyze",
            "language": "English",
        },
        headers=headers,
    )

    query = (
        f"/api/v1/contents?search=consensus&courseId={course1.id}&contentType=mcq"
        "&status=approved&difficulty=hard&bloomLevel=Analyze&language=English"
    )
    res = client.get(query, headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["items"][0]["title"] == "Distributed Consensus Raft Quiz"


def test_pagination(client: TestClient, db_session: Session):
    """
    5. Pagination: Verifies items, total, page, page_size, total_pages returned correctly.
    """
    faculty = _create_faculty(db_session, "paginate@univ.edu", "Prof. Paginate")
    course = _create_course(db_session, faculty.id, "PG101", "Pagination Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    for i in range(5):
        client.post(
            "/api/v1/contents",
            json={"courseId": str(course.id), "title": f"Quiz {i+1}", "contentType": "mcq"},
            headers=headers,
        )

    res = client.get("/api/v1/contents?page=2&pageSize=2", headers=headers)
    assert res.status_code == 200
    data = res.json()

    assert data["total"] == 5
    assert data["page"] == 2
    assert (data.get("pageSize") == 2 or data.get("page_size") == 2)
    assert (data.get("totalPages") == 3 or data.get("total_pages") == 3)
    assert len(data["items"]) == 2


def test_ascending_sort(client: TestClient, db_session: Session):
    """
    6. Ascending sort: Verifies sort_by and sort_order=asc sorts items in ascending order.
    """
    faculty = _create_faculty(db_session, "sort_asc@univ.edu", "Prof. Sort Asc")
    course = _create_course(db_session, faculty.id, "SA101", "Sort Asc Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Beta Quiz", "contentType": "mcq"}, headers=headers)
    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Alpha Quiz", "contentType": "mcq"}, headers=headers)
    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Gamma Quiz", "contentType": "mcq"}, headers=headers)

    res = client.get("/api/v1/contents?sortBy=title&sortOrder=asc", headers=headers)
    assert res.status_code == 200
    titles = [item["title"] for item in res.json()["items"]]
    assert titles == ["Alpha Quiz", "Beta Quiz", "Gamma Quiz"]


def test_descending_sort(client: TestClient, db_session: Session):
    """
    7. Descending sort: Verifies sort_by and sort_order=desc sorts items in descending order.
    """
    faculty = _create_faculty(db_session, "sort_desc@univ.edu", "Prof. Sort Desc")
    course = _create_course(db_session, faculty.id, "SD201", "Sort Desc Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Alpha Quiz", "contentType": "mcq"}, headers=headers)
    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Beta Quiz", "contentType": "mcq"}, headers=headers)
    client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "Gamma Quiz", "contentType": "mcq"}, headers=headers)

    res = client.get("/api/v1/contents?sortBy=title&sortOrder=desc", headers=headers)
    assert res.status_code == 200
    titles = [item["title"] for item in res.json()["items"]]
    assert titles == ["Gamma Quiz", "Beta Quiz", "Alpha Quiz"]


def test_faculty_isolation_with_search(client: TestClient, db_session: Session):
    """
    8. Faculty isolation: Verifies search queries never expose another faculty's matching content.
    """
    faculty1 = _create_faculty(db_session, "iso1@univ.edu", "Faculty Iso 1")
    faculty2 = _create_faculty(db_session, "iso2@univ.edu", "Faculty Iso 2")

    course1 = _create_course(db_session, faculty1.id, "IS101", "Iso Course 1")
    course2 = _create_course(db_session, faculty2.id, "IS102", "Iso Course 2")

    token1 = create_access_token(subject=str(faculty1.id))
    token2 = create_access_token(subject=str(faculty2.id))

    headers1 = {"Authorization": f"Bearer {token1}"}
    headers2 = {"Authorization": f"Bearer {token2}"}

    # Faculty 1 creates content with secret keyword 'QuantumCrypt'
    client.post(
        "/api/v1/contents",
        json={"courseId": str(course1.id), "title": "QuantumCrypt Key Exchange", "contentType": "activity"},
        headers=headers1,
    )

    # Faculty 2 searches for 'QuantumCrypt' -> returns 0 items
    res2 = client.get("/api/v1/contents?search=QuantumCrypt", headers=headers2)
    assert res2.status_code == 200
    assert res2.json()["total"] == 0
    assert len(res2.json()["items"]) == 0

    # Faculty 1 searches for 'QuantumCrypt' -> returns 1 item
    res1 = client.get("/api/v1/contents?search=QuantumCrypt", headers=headers1)
    assert res1.status_code == 200
    assert res1.json()["total"] == 1


def test_invalid_sort_field_handling(client: TestClient, db_session: Session):
    """
    9. Invalid sort field handling: Verifies dangerous/unknown sort fields are rejected safely (400 Bad Request).
    """
    faculty = _create_faculty(db_session, "sort_inj@univ.edu", "Prof. Sort Injection")
    course = _create_course(db_session, faculty.id, "SI101", "Sort Injection Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    # Attempt arbitrary column / injection attempt
    res = client.get("/api/v1/contents?sortBy=non_existent_column;DROP+TABLE+contents;--", headers=headers)
    assert res.status_code == 400
    assert "Invalid sort field" in res.json()["detail"]


# =====================================================================
# B7-D Duplicate Detection Focused Tests
# =====================================================================

def test_duplicate_exact(client: TestClient, db_session: Session):
    """
    1. Exact duplicate: Verifies identical title and content_data triggers duplicate detection (isDuplicate=True, score>=0.98).
    """
    faculty = _create_faculty(db_session, "dup_exact@univ.edu", "Prof. Dup Exact")
    course = _create_course(db_session, faculty.id, "DE101", "Exact Dup Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    payload = {
        "courseId": str(course.id),
        "title": "Module 1 Fundamentals Quiz",
        "contentType": "mcq",
        "content": {"questions": [{"prompt": "What is Python?", "answer": "A programming language"}]},
    }
    create_res = client.post("/api/v1/contents", json=payload, headers=headers)
    assert create_res.status_code == 201
    created_id = create_res.json()["id"]

    check_res = client.post("/api/v1/contents/check-duplicate", json=payload, headers=headers)
    assert check_res.status_code == 200
    data = check_res.json()
    assert data["isDuplicate"] is True
    assert data["similarityScore"] >= 0.98
    assert data["matchedContentId"] == created_id
    assert data["matchedTitle"] == "Module 1 Fundamentals Quiz"


def test_duplicate_near(client: TestClient, db_session: Session):
    """
    2. Near duplicate: Verifies minor whitespace, capitalization, punctuation, or slight word variance triggers duplicate (isDuplicate=True, score>=0.80).
    """
    faculty = _create_faculty(db_session, "dup_near@univ.edu", "Prof. Dup Near")
    course = _create_course(db_session, faculty.id, "DN101", "Near Dup Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Algorithms & Complexity Exam",
            "contentType": "assessment",
            "content": {"questions": [{"prompt": "Explain Big O notation and asymptotic limits."}]},
        },
        headers=headers,
    )

    near_payload = {
        "courseId": str(course.id),
        "title": "algorithms  and complexity  exam",  # slight casing and spacing
        "contentType": "assessment",
        "content": {"questions": [{"prompt": "Explain Big-O notation and asymptotic upper bounds."}]},  # slight wording
    }

    check_res = client.post("/api/v1/contents/check-duplicate", json=near_payload, headers=headers)
    assert check_res.status_code == 200
    data = check_res.json()
    assert data["isDuplicate"] is True
    assert data["similarityScore"] >= 0.80
    assert data["matchedTitle"] == "Algorithms & Complexity Exam"


def test_duplicate_clearly_different(client: TestClient, db_session: Session):
    """
    3. Clearly different content: Verifies distinct topic/content returns isDuplicate=False, null matches.
    """
    faculty = _create_faculty(db_session, "dup_diff@univ.edu", "Prof. Dup Diff")
    course = _create_course(db_session, faculty.id, "DD101", "Different Dup Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Calculus Integration Rules",
            "contentType": "mcq",
            "content": {"topic": "Definite integrals and FTC"},
        },
        headers=headers,
    )

    diff_payload = {
        "courseId": str(course.id),
        "title": "Quantum Mechanical Wave Functions",
        "contentType": "mcq",
        "content": {"topic": "Schrodinger equation and probability densities"},
    }

    check_res = client.post("/api/v1/contents/check-duplicate", json=diff_payload, headers=headers)
    assert check_res.status_code == 200
    data = check_res.json()
    assert data["isDuplicate"] is False
    assert data["similarityScore"] < 0.50
    assert data["matchedContentId"] is None
    assert data["matchedTitle"] is None


def test_duplicate_faculty_isolation(client: TestClient, db_session: Session):
    """
    4. Faculty isolation: Verifies content owned by Faculty A is never matched or exposed when Faculty B runs check-duplicate.
    """
    faculty_a = _create_faculty(db_session, "dup_iso_a@univ.edu", "Prof. Dup Iso A")
    faculty_b = _create_faculty(db_session, "dup_iso_b@univ.edu", "Prof. Dup Iso B")

    course_a = _create_course(db_session, faculty_a.id, "IA101", "Course Iso A")
    course_b = _create_course(db_session, faculty_b.id, "IB101", "Course Iso B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    secret_payload = {
        "courseId": str(course_a.id),
        "title": "Top Secret Exam Questions",
        "contentType": "assessment",
        "content": {"secretQuestion": "Classified university test question 42"},
    }
    client.post("/api/v1/contents", json=secret_payload, headers=headers_a)

    # Faculty B checks the identical title/content within Faculty B's course
    check_b_payload = {
        "courseId": str(course_b.id),
        "title": "Top Secret Exam Questions",
        "contentType": "assessment",
        "content": {"secretQuestion": "Classified university test question 42"},
    }
    check_res = client.post("/api/v1/contents/check-duplicate", json=check_b_payload, headers=headers_b)
    assert check_res.status_code == 200
    data = check_res.json()
    # Must NOT match Faculty A's content
    assert data["isDuplicate"] is False
    assert data["matchedContentId"] is None
    assert data["matchedTitle"] is None


def test_duplicate_course_content_type_filtering(client: TestClient, db_session: Session):
    """
    5. Course/content-type filtering: Verifies matching is scoped to the specific course_id and content_type.
    """
    faculty = _create_faculty(db_session, "dup_scope@univ.edu", "Prof. Dup Scope")
    course1 = _create_course(db_session, faculty.id, "SC101", "Scope Course 1")
    course2 = _create_course(db_session, faculty.id, "SC102", "Scope Course 2")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course1.id),
            "title": "Discrete Math Graph Quiz",
            "contentType": "mcq",
            "content": {"questions": ["Eulerian path conditions"]},
        },
        headers=headers,
    )

    # Same faculty, same content, but different course (course2) -> No match
    check_diff_course = client.post(
        "/api/v1/contents/check-duplicate",
        json={
            "courseId": str(course2.id),
            "title": "Discrete Math Graph Quiz",
            "contentType": "mcq",
            "content": {"questions": ["Eulerian path conditions"]},
        },
        headers=headers,
    )
    assert check_diff_course.status_code == 200
    assert check_diff_course.json()["isDuplicate"] is False

    # Same faculty, same course, but different contentType ('activity' instead of 'mcq') -> No match
    check_diff_type = client.post(
        "/api/v1/contents/check-duplicate",
        json={
            "courseId": str(course1.id),
            "title": "Discrete Math Graph Quiz",
            "contentType": "activity",
            "content": {"questions": ["Eulerian path conditions"]},
        },
        headers=headers,
    )
    assert check_diff_type.status_code == 200
    assert check_diff_type.json()["isDuplicate"] is False


def test_duplicate_empty_minimal_content_data(client: TestClient, db_session: Session):
    """
    6. Empty/minimal content_data: Verifies handles empty dict / minimal payload gracefully without runtime errors.
    """
    faculty = _create_faculty(db_session, "dup_empty@univ.edu", "Prof. Dup Empty")
    course = _create_course(db_session, faculty.id, "EM101", "Empty Dup Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Minimal Skeleton Notes", "contentType": "learning_material", "content": {}},
        headers=headers,
    )

    # Identical title with empty content payload
    res_match = client.post(
        "/api/v1/contents/check-duplicate",
        json={"courseId": str(course.id), "title": "Minimal Skeleton Notes", "contentType": "learning_material", "content": {}},
        headers=headers,
    )
    assert res_match.status_code == 200
    assert res_match.json()["isDuplicate"] is True
    assert res_match.json()["matchedTitle"] == "Minimal Skeleton Notes"

    # Different title with empty content payload
    res_no_match = client.post(
        "/api/v1/contents/check-duplicate",
        json={"courseId": str(course.id), "title": "Totally Unrelated Notes", "contentType": "learning_material", "content": {}},
        headers=headers,
    )
    assert res_no_match.status_code == 200
    assert res_no_match.json()["isDuplicate"] is False


def test_duplicate_no_matching_content(client: TestClient, db_session: Session):
    """
    7. No matching content: Verifies when course has zero content, returns isDuplicate=False, similarityScore=0.0, null matches.
    """
    faculty = _create_faculty(db_session, "dup_none@univ.edu", "Prof. Dup None")
    course = _create_course(db_session, faculty.id, "NO101", "Empty Course")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/v1/contents/check-duplicate",
        json={"courseId": str(course.id), "title": "First Quiz Ever", "contentType": "mcq", "content": {"q": 1}},
        headers=headers,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["isDuplicate"] is False
    assert data["similarityScore"] == 0.0
    assert data["matchedContentId"] is None
    assert data["matchedTitle"] is None


# =====================================================================
# B7-E Content Version History Focused Tests
# =====================================================================

def test_version_table_creation(db_session: Session):
    """
    1. Version table creation: Verifies content_versions table exists and schema matches requirements.
    """
    from sqlalchemy import inspect
    inspector = inspect(db_session.bind)
    tables = inspector.get_table_names()
    assert "content_versions" in tables

    columns = {col["name"]: col for col in inspector.get_columns("content_versions")}
    assert "id" in columns
    assert "content_id" in columns
    assert "created_by" in columns
    assert "version_number" in columns
    assert "title" in columns
    assert "status" in columns
    assert "generation_config" in columns
    assert "content_data" in columns
    assert "created_at" in columns


def test_first_version_snapshot(client: TestClient, db_session: Session):
    """
    2. First version snapshot: Verifies that updating a content item creates a snapshot of version 1.
    """
    faculty = _create_faculty(db_session, "snap1@univ.edu", "Prof. Snap One")
    course = _create_course(db_session, faculty.id, "VH101", "Version Course 1")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Initial Title v1",
            "contentType": "mcq",
            "description": "Initial description v1",
            "difficulty": "easy",
            "content": {"questions": ["Q1"]},
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]
    assert create_res.json()["versionNumber"] == 1

    # First update: changes title and difficulty
    patch_res = client.patch(
        f"/api/v1/contents/{content_id}",
        json={"title": "Updated Title v2", "difficulty": "medium"},
        headers=headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["versionNumber"] == 2

    # Check that version 1 snapshot was preserved
    ver_res = client.get(f"/api/v1/contents/{content_id}/versions", headers=headers)
    assert ver_res.status_code == 200
    ver_data = ver_res.json()
    assert ver_data["total"] == 1
    v1 = ver_data["items"][0]
    assert v1["versionNumber"] == 1
    assert v1["title"] == "Initial Title v1"
    assert v1["difficulty"] == "easy"


def test_second_version_snapshot(client: TestClient, db_session: Session):
    """
    3. Second version snapshot: Verifies a second update creates a snapshot of version 2.
    """
    faculty = _create_faculty(db_session, "snap2@univ.edu", "Prof. Snap Two")
    course = _create_course(db_session, faculty.id, "VH102", "Version Course 2")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Base Title", "contentType": "assessment"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # First update -> creates snapshot of v1, content becomes v2
    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Second Title"}, headers=headers)
    # Second update -> creates snapshot of v2, content becomes v3
    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Third Title"}, headers=headers)

    ver_res = client.get(f"/api/v1/contents/{content_id}/versions", headers=headers)
    assert ver_res.status_code == 200
    versions = ver_res.json()["items"]
    assert len(versions) == 2
    # Ordered desc: [v2, v1]
    assert versions[0]["versionNumber"] == 2
    assert versions[0]["title"] == "Second Title"
    assert versions[1]["versionNumber"] == 1
    assert versions[1]["title"] == "Base Title"


def test_version_numbers_increment(client: TestClient, db_session: Session):
    """
    4. Version numbers increment correctly: Verifies content version transitions from 1 -> 2 -> 3 -> 4.
    """
    faculty = _create_faculty(db_session, "snap_inc@univ.edu", "Prof. Snap Inc")
    course = _create_course(db_session, faculty.id, "VH103", "Version Course 3")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    res0 = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "V1", "contentType": "mcq"},
        headers=headers,
    )
    content_id = res0.json()["id"]
    assert res0.json()["versionNumber"] == 1

    res1 = client.patch(f"/api/v1/contents/{content_id}", json={"title": "V2"}, headers=headers)
    assert res1.json()["versionNumber"] == 2

    res2 = client.patch(f"/api/v1/contents/{content_id}", json={"title": "V3"}, headers=headers)
    assert res2.json()["versionNumber"] == 3

    res3 = client.patch(f"/api/v1/contents/{content_id}", json={"title": "V4"}, headers=headers)
    assert res3.json()["versionNumber"] == 4


def test_historical_data_remains_unchanged(client: TestClient, db_session: Session):
    """
    5. Historical data remains unchanged: Verifies modifying current content does not overwrite historical snapshots.
    """
    faculty = _create_faculty(db_session, "snap_hist@univ.edu", "Prof. Snap Hist")
    course = _create_course(db_session, faculty.id, "VH104", "Version Course 4")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    initial_content = {"questions": [{"id": "q1", "text": "Immutable question 1"}]}
    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Historical Title Original",
            "contentType": "mcq",
            "description": "Original description",
            "content": initial_content,
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Multiple mutations
    client.patch(
        f"/api/v1/contents/{content_id}",
        json={
            "title": "Drastic Mutation 1",
            "description": "Mutated description 1",
            "content": {"questions": ["Totally different"]},
        },
        headers=headers,
    )
    client.patch(
        f"/api/v1/contents/{content_id}",
        json={
            "title": "Drastic Mutation 2",
            "description": "Mutated description 2",
            "content": {"questions": ["Another different"]},
        },
        headers=headers,
    )

    # Retrieve Version 1 snapshot and confirm original data is pristine
    v1_res = client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers)
    assert v1_res.status_code == 200
    v1_data = v1_res.json()
    assert v1_data["versionNumber"] == 1
    assert v1_data["title"] == "Historical Title Original"
    assert v1_data["description"] == "Original description"
    assert v1_data["content"] == initial_content


def test_list_versions(client: TestClient, db_session: Session):
    """
    6. List versions: Verifies GET /api/v1/contents/{content_id}/versions returns all versions with metadata.
    """
    faculty = _create_faculty(db_session, "snap_list@univ.edu", "Prof. Snap List")
    course = _create_course(db_session, faculty.id, "VH105", "Version Course 5")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "List Test Base", "contentType": "activity"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Initially 0 versions
    res_empty = client.get(f"/api/v1/contents/{content_id}/versions", headers=headers)
    assert res_empty.status_code == 200
    assert res_empty.json()["total"] == 0
    assert len(res_empty.json()["items"]) == 0

    # Create 3 updates
    for i in range(3):
        client.patch(f"/api/v1/contents/{content_id}", json={"title": f"List Test Update {i+1}"}, headers=headers)

    res_full = client.get(f"/api/v1/contents/{content_id}/versions", headers=headers)
    assert res_full.status_code == 200
    data = res_full.json()
    assert data["total"] == 3
    assert data["contentId"] == content_id
    assert [v["versionNumber"] for v in data["items"]] == [3, 2, 1]


def test_retrieve_specific_version(client: TestClient, db_session: Session):
    """
    7. Retrieve specific version: Verifies GET /api/v1/contents/{content_id}/versions/{version_number}.
    """
    faculty = _create_faculty(db_session, "snap_get@univ.edu", "Prof. Snap Get")
    course = _create_course(db_session, faculty.id, "VH106", "Version Course 6")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Specific V1", "contentType": "mcq", "difficulty": "easy"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    client.patch(
        f"/api/v1/contents/{content_id}",
        json={"title": "Specific V2", "difficulty": "hard"},
        headers=headers,
    )

    # Valid specific version
    res_v1 = client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers)
    assert res_v1.status_code == 200
    assert res_v1.json()["versionNumber"] == 1
    assert res_v1.json()["title"] == "Specific V1"
    assert res_v1.json()["difficulty"] == "easy"

    # Non-existent version number -> 404
    res_v99 = client.get(f"/api/v1/contents/{content_id}/versions/99", headers=headers)
    assert res_v99.status_code == 404


def test_version_faculty_ownership_isolation(client: TestClient, db_session: Session):
    """
    8. Faculty ownership isolation: Verifies versions are tagged with created_by faculty and scoped to owner.
    """
    faculty = _create_faculty(db_session, "snap_iso@univ.edu", "Prof. Snap Iso")
    course = _create_course(db_session, faculty.id, "VH107", "Version Course 7")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Owner Iso Test", "contentType": "learning_material"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Owner Iso Test Updated"}, headers=headers)

    res = client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers)
    assert res.status_code == 200
    assert res.json()["createdBy"] == str(faculty.id)


def test_version_cross_faculty_access_404(client: TestClient, db_session: Session):
    """
    9. Cross-faculty access returns 404: Verifies Faculty B cannot list or view Faculty A's version history.
    """
    faculty_a = _create_faculty(db_session, "cross_a@univ.edu", "Prof. Cross A")
    faculty_b = _create_faculty(db_session, "cross_b@univ.edu", "Prof. Cross B")

    course_a = _create_course(db_session, faculty_a.id, "VH108", "Version Course Cross A")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course_a.id), "title": "Faculty A Secret Content", "contentType": "assessment"},
        headers=headers_a,
    )
    content_id = create_res.json()["id"]

    # Faculty A updates to generate version 1 snapshot
    client.patch(
        f"/api/v1/contents/{content_id}",
        json={"title": "Faculty A Secret Content Modified"},
        headers=headers_a,
    )

    # Faculty B attempts to list Faculty A's versions -> 404
    assert client.get(f"/api/v1/contents/{content_id}/versions", headers=headers_b).status_code == 404

    # Faculty B attempts to retrieve Faculty A's version 1 -> 404
    assert client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers_b).status_code == 404


# =====================================================================
# B7-F Content Version Restore Focused Tests
# =====================================================================

def test_restore_existing_version(client: TestClient, db_session: Session):
    """
    1. Restore an existing version: Verifies POST /api/v1/contents/{content_id}/versions/{version_number}/restore succeeds.
    """
    faculty = _create_faculty(db_session, "rst_exist@univ.edu", "Prof. Restore Exist")
    course = _create_course(db_session, faculty.id, "VR101", "Restore Course 1")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Original Title v1", "contentType": "mcq"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Update to v2
    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Updated Title v2"}, headers=headers)

    # Restore v1
    restore_res = client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)
    assert restore_res.status_code == 200
    restored = restore_res.json()
    assert restored["title"] == "Original Title v1"
    assert restored["versionNumber"] == 3


def test_restored_fields_match_historical_version(client: TestClient, db_session: Session):
    """
    2. Restored fields match historical version: Verifies title, description, difficulty, bloomLevel, language, questionCount, status.
    """
    faculty = _create_faculty(db_session, "rst_fields@univ.edu", "Prof. Restore Fields")
    course = _create_course(db_session, faculty.id, "VR102", "Restore Course 2")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Historical Title v1",
            "contentType": "assessment",
            "description": "Historical description v1",
            "difficulty": "easy",
            "bloomLevel": "Remember",
            "language": "Tamil",
            "questionCount": 10,
            "status": "draft",
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Mutate everything in v2
    client.patch(
        f"/api/v1/contents/{content_id}",
        json={
            "title": "Completely Changed v2",
            "description": "Changed description v2",
            "difficulty": "hard",
            "bloomLevel": "Evaluate",
            "language": "English",
            "questionCount": 50,
            "status": "approved",
        },
        headers=headers,
    )

    # Restore v1
    restore_res = client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)
    assert restore_res.status_code == 200
    data = restore_res.json()
    assert data["title"] == "Historical Title v1"
    assert data["description"] == "Historical description v1"
    assert data["difficulty"] == "easy"
    assert data["bloomLevel"] == "Remember"
    assert data["language"] == "Tamil"
    assert data["questionCount"] == 10
    assert data["status"] == "draft"


def test_current_state_before_restore_preserved_as_new_snapshot(client: TestClient, db_session: Session):
    """
    3. Current state before restore is preserved as a new history snapshot.
    """
    faculty = _create_faculty(db_session, "rst_snap@univ.edu", "Prof. Restore Snap")
    course = _create_course(db_session, faculty.id, "VR103", "Restore Course 3")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "State V1", "contentType": "mcq"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Mutate to V2
    client.patch(f"/api/v1/contents/{content_id}", json={"title": "State V2 Before Restore"}, headers=headers)

    # Restore V1 -> content becomes V3
    client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)

    # List versions: should now contain V2 (the state right before restore) as well as V1!
    ver_res = client.get(f"/api/v1/contents/{content_id}/versions", headers=headers)
    assert ver_res.status_code == 200
    versions = ver_res.json()["items"]
    assert len(versions) == 2
    # Ordered desc: [v2, v1]
    assert versions[0]["versionNumber"] == 2
    assert versions[0]["title"] == "State V2 Before Restore"
    assert versions[1]["versionNumber"] == 1
    assert versions[1]["title"] == "State V1"


def test_selected_historical_record_remains_unchanged(client: TestClient, db_session: Session):
    """
    4. Selected historical record remains unchanged during and after restore.
    """
    faculty = _create_faculty(db_session, "rst_immut@univ.edu", "Prof. Restore Immut")
    course = _create_course(db_session, faculty.id, "VR104", "Restore Course 4")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course.id), "title": "Original Immutable Title", "contentType": "mcq"},
        headers=headers,
    )
    content_id = create_res.json()["id"]

    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Intermediate Mutation"}, headers=headers)

    # Fetch V1 before restore
    v1_before = client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers).json()

    # Perform restore
    client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)

    # Fetch V1 after restore
    v1_after = client.get(f"/api/v1/contents/{content_id}/versions/1", headers=headers).json()

    assert v1_before == v1_after
    assert v1_after["title"] == "Original Immutable Title"


def test_restore_version_number_increments(client: TestClient, db_session: Session):
    """
    5. Version number increments correctly upon restore (e.g. 1 -> 2 -> 3).
    """
    faculty = _create_faculty(db_session, "rst_num@univ.edu", "Prof. Restore Num")
    course = _create_course(db_session, faculty.id, "VR105", "Restore Course 5")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    c_res = client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "v1", "contentType": "mcq"}, headers=headers)
    content_id = c_res.json()["id"]
    assert c_res.json()["versionNumber"] == 1

    p_res = client.patch(f"/api/v1/contents/{content_id}", json={"title": "v2"}, headers=headers)
    assert p_res.json()["versionNumber"] == 2

    r_res = client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)
    assert r_res.json()["versionNumber"] == 3


def test_restore_invalid_version_404(client: TestClient, db_session: Session):
    """
    6. Restoring an invalid/non-existent version returns 404.
    """
    faculty = _create_faculty(db_session, "rst_404@univ.edu", "Prof. Restore 404")
    course = _create_course(db_session, faculty.id, "VR106", "Restore Course 6")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    c_res = client.post("/api/v1/contents", json={"courseId": str(course.id), "title": "v1", "contentType": "mcq"}, headers=headers)
    content_id = c_res.json()["id"]

    # Attempt to restore version 99 which does not exist
    res = client.post(f"/api/v1/contents/{content_id}/versions/99/restore", headers=headers)
    assert res.status_code == 404
    assert "Version 99 not found" in res.json()["detail"]


def test_restore_cross_faculty_404(client: TestClient, db_session: Session):
    """
    7. Cross-faculty restore returns 404: Faculty B cannot restore Faculty A's content versions.
    """
    faculty_a = _create_faculty(db_session, "rst_cross_a@univ.edu", "Prof. Rst Cross A")
    faculty_b = _create_faculty(db_session, "rst_cross_b@univ.edu", "Prof. Rst Cross B")

    course_a = _create_course(db_session, faculty_a.id, "VR107", "Restore Course Cross A")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    create_res = client.post(
        "/api/v1/contents",
        json={"courseId": str(course_a.id), "title": "Faculty A Original Content", "contentType": "assessment"},
        headers=headers_a,
    )
    content_id = create_res.json()["id"]

    client.patch(f"/api/v1/contents/{content_id}", json={"title": "Faculty A Modified Content"}, headers=headers_a)

    # Faculty B attempts to restore Faculty A's content -> 404
    res_b = client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers_b)
    assert res_b.status_code == 404


def test_restore_jsonb_content_data_and_config(client: TestClient, db_session: Session):
    """
    8. JSONB content_data and generation_config restore correctly: Deep payloads preserved.
    """
    faculty = _create_faculty(db_session, "rst_jsonb@univ.edu", "Prof. Restore JSONB")
    course = _create_course(db_session, faculty.id, "VR108", "Restore Course 8")
    token = create_access_token(subject=str(faculty.id))
    headers = {"Authorization": f"Bearer {token}"}

    original_config = {"temperature": 0.4, "maxTokens": 1024, "seed": 42}
    original_data = {
        "questions": [
            {
                "id": "q1",
                "question": "What is the time complexity of binary search?",
                "options": ["O(1)", "O(log n)", "O(n)", "O(n^2)"],
                "correctIndex": 1,
            }
        ]
    }

    create_res = client.post(
        "/api/v1/contents",
        json={
            "courseId": str(course.id),
            "title": "Binary Search Quiz",
            "contentType": "mcq",
            "generationConfig": original_config,
            "content": original_data,
        },
        headers=headers,
    )
    content_id = create_res.json()["id"]

    # Mutate JSONB fields drastically
    client.patch(
        f"/api/v1/contents/{content_id}",
        json={
            "generationConfig": {"temperature": 1.0, "maxTokens": 4096},
            "content": {"questions": []},
        },
        headers=headers,
    )

    # Restore v1
    restore_res = client.post(f"/api/v1/contents/{content_id}/versions/1/restore", headers=headers)
    assert restore_res.status_code == 200
    restored = restore_res.json()

    assert restored["generationConfig"] == original_config
    assert restored["content"] == original_data




