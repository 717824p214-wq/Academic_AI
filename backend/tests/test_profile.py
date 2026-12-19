import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty


def _create_test_faculty(db: Session, email: str = "prof.smith@dit.edu", full_name: str = "Prof. John Smith") -> Faculty:
    faculty = Faculty(
        full_name=full_name,
        institutional_email=email,
        contact_email="john.smith.personal@gmail.com",
        institution_id="inst-1",
        institution_name="Demo Institute of Technology",
        department="Computer Science & Engineering",
        designation="Professor",
        faculty_id="FAC-CS-099",
        phone="+1-555-0144",
        avatar="https://api.dicebear.com/7.x/avataaars/svg?seed=John",
        password_hash=hash_password("SecurePassword@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(faculty)
    db.commit()
    db.refresh(faculty)
    return faculty


def test_authenticated_faculty_can_retrieve_profile(client: TestClient, db_session: Session):
    """1. Authenticated faculty can retrieve safe profile information."""
    faculty = _create_test_faculty(db_session, "prof.retrieve@dit.edu", "Prof. Retrieve")
    token = create_access_token(subject=str(faculty.id))

    resp = client.get(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(faculty.id)
    assert data["fullName"] == "Prof. Retrieve"
    assert data["institutionalEmail"] == "prof.retrieve@dit.edu"
    assert data["department"] == "Computer Science & Engineering"
    assert data["designation"] == "Professor"
    assert data["verificationStatus"] == "verified"
    assert data["isActive"] is True
    assert "password" not in data
    assert "password_hash" not in data


def test_unauthenticated_profile_request_returns_401(client: TestClient):
    """2. Unauthenticated profile request returns 401."""
    resp = client.get("/api/v1/faculty/profile")
    assert resp.status_code == 401


def test_authenticated_faculty_can_update_allowed_profile_fields(client: TestClient, db_session: Session):
    """3. Authenticated faculty can update permitted profile fields."""
    faculty = _create_test_faculty(db_session, "prof.update@dit.edu", "Prof. Before Update")
    token = create_access_token(subject=str(faculty.id))

    update_payload = {
        "fullName": "Prof. Updated Name",
        "contactEmail": "prof.updated.personal@gmail.com",
        "phone": "+1-555-9988",
        "department": "Information Technology",
        "designation": "Head of Department",
        "avatar": "https://api.dicebear.com/7.x/avataaars/svg?seed=Updated",
    }

    resp = client.put(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token}"},
        json=update_payload,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["fullName"] == "Prof. Updated Name"
    assert data["contactEmail"] == "prof.updated.personal@gmail.com"
    assert data["phone"] == "+1-555-9988"
    assert data["department"] == "Information Technology"
    assert data["designation"] == "Head of Department"
    assert data["avatar"] == "https://api.dicebear.com/7.x/avataaars/svg?seed=Updated"


def test_forbidden_profile_fields_cannot_be_modified(client: TestClient, db_session: Session):
    """4 & 5. Institutional email, faculty ID, and verification status cannot be modified via profile update."""
    faculty = _create_test_faculty(db_session, "prof.immutable@dit.edu", "Prof. Immutable")
    token = create_access_token(subject=str(faculty.id))

    # Attacker tries to modify institutionalEmail, facultyId, and verificationStatus
    malicious_payload = {
        "fullName": "Prof. Modified",
        "institutionalEmail": "hacked@another.edu",
        "institutional_email": "hacked@another.edu",
        "facultyId": "HACKED-001",
        "faculty_id": "HACKED-001",
        "verificationStatus": "pending",
        "is_active": False,
        "id": str(uuid.uuid4()),
    }

    resp = client.put(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token}"},
        json=malicious_payload,
    )
    assert resp.status_code == 200
    data = resp.json()

    # Re-fetch from DB directly
    db_session.expire_all()
    reloaded = db_session.get(Faculty, faculty.id)
    assert reloaded.institutional_email == "prof.immutable@dit.edu"
    assert reloaded.faculty_id == "FAC-CS-099"
    assert reloaded.verification_status == "verified"
    assert reloaded.is_active is True
    assert reloaded.full_name == "Prof. Modified"


def test_profile_validation_errors(client: TestClient, db_session: Session):
    """6. Invalid profile inputs return 422 Unprocessable Entity."""
    faculty = _create_test_faculty(db_session, "prof.val@dit.edu", "Prof. Val")
    token = create_access_token(subject=str(faculty.id))

    # Invalid contact email format
    resp = client.put(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token}"},
        json={"contactEmail": "not-an-email"},
    )
    assert resp.status_code == 422


def test_faculty_isolation_enforced(client: TestClient, db_session: Session):
    """7. Profile update is strictly scoped to the token holder; clients cannot manipulate target identity."""
    faculty1 = _create_test_faculty(db_session, "faculty1@dit.edu", "Faculty One")
    faculty2 = _create_test_faculty(db_session, "faculty2@dit.edu", "Faculty Two")

    token1 = create_access_token(subject=str(faculty1.id))

    resp = client.put(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token1}"},
        json={"fullName": "Faculty One Updated"},
    )
    assert resp.status_code == 200

    # Ensure faculty2 was untouched
    db_session.expire_all()
    f2_db = db_session.get(Faculty, faculty2.id)
    assert f2_db.full_name == "Faculty Two"


def test_cross_user_profile_access_rejected(client: TestClient, db_session: Session):
    """Cross-user: Faculty A cannot read or mutate Faculty B's profile."""
    faculty_a = _create_test_faculty(db_session, "user.a@dit.edu", "User A")
    faculty_b = _create_test_faculty(db_session, "user.b@dit.edu", "User B")

    token_a = create_access_token(subject=str(faculty_a.id))

    # User A GET profile returns ONLY User A
    resp_a = client.get("/api/v1/faculty/profile", headers={"Authorization": f"Bearer {token_a}"})
    assert resp_a.status_code == 200
    assert resp_a.json()["id"] == str(faculty_a.id)
    assert resp_a.json()["institutionalEmail"] == "user.a@dit.edu"

    # User A tries to send User B's ID in payload to hijack User B's profile
    resp_update = client.put(
        "/api/v1/faculty/profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"id": str(faculty_b.id), "fullName": "Hacked User B", "contactEmail": "hacker@evil.com"},
    )
    assert resp_update.status_code == 200

    # Verify User B remains completely untouched
    db_session.expire_all()
    b_in_db = db_session.get(Faculty, faculty_b.id)
    assert b_in_db.full_name == "User B"
    assert b_in_db.contact_email == "john.smith.personal@gmail.com"


def test_sensitive_fields_not_exposed_in_profile(client: TestClient, db_session: Session):
    """Never return password_hash, refresh tokens, verification tokens, or internal security fields."""
    faculty = _create_test_faculty(db_session, "security.check@dit.edu", "Security Check")
    token = create_access_token(subject=str(faculty.id))

    resp = client.get("/api/v1/faculty/profile", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()

    for forbidden in ["password", "password_hash", "refresh_tokens", "verification_tokens", "token_hash"]:
        assert forbidden not in data

