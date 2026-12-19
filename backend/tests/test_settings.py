import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.faculty_settings import FacultySettings


def _create_test_faculty(db: Session, email: str, name: str) -> Faculty:
    faculty = Faculty(
        full_name=name,
        institutional_email=email,
        institution_id="inst-1",
        institution_name="Demo Institute of Technology",
        department="Computer Science",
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


def test_authenticated_faculty_can_retrieve_settings(client: TestClient, db_session: Session):
    """1 & 2. Authenticated faculty can retrieve settings; default settings are provisioned automatically."""
    faculty = _create_test_faculty(db_session, "settings.test1@dit.edu", "Prof. Settings")
    token = create_access_token(subject=str(faculty.id))

    resp = client.get(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["theme"] == "light"
    assert "notifications" in data
    assert data["notifications"]["emailNotifications"] is True
    assert data["notifications"]["contentGenerationNotifications"] is True
    assert "academic" in data
    assert data["academic"]["defaultDifficulty"] == "medium"
    assert data["academic"]["defaultContentLanguage"] == "English"
    assert data["academic"]["defaultQuestionStyle"] == "bloom-aligned"


def test_authenticated_faculty_can_update_settings(client: TestClient, db_session: Session):
    """3. Authenticated faculty can update theme, notification preferences, and academic preferences."""
    faculty = _create_test_faculty(db_session, "settings.test2@dit.edu", "Prof. UpdateSettings")
    token = create_access_token(subject=str(faculty.id))

    payload = {
        "theme": "dark",
        "notifications": {
            "emailNotifications": False,
            "systemNotifications": False,
        },
        "academic": {
            "defaultDifficulty": "hard",
            "defaultQuestionStyle": "conceptual",
            "autoSaveDrafts": False,
        },
    }

    resp = client.put(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["theme"] == "dark"
    assert data["notifications"]["emailNotifications"] is False
    assert data["notifications"]["systemNotifications"] is False
    assert data["notifications"]["contentGenerationNotifications"] is True  # preserved default
    assert data["academic"]["defaultDifficulty"] == "hard"
    assert data["academic"]["defaultQuestionStyle"] == "conceptual"
    assert data["academic"]["autoSaveDrafts"] is False


def test_unauthenticated_settings_request_returns_401(client: TestClient):
    """4. Unauthenticated request to settings returns 401."""
    resp = client.get("/api/v1/faculty/settings")
    assert resp.status_code == 401


def test_invalid_settings_theme_rejected(client: TestClient, db_session: Session):
    """5. Invalid theme option returns 422 validation error."""
    faculty = _create_test_faculty(db_session, "settings.test3@dit.edu", "Prof. InvalidTheme")
    token = create_access_token(subject=str(faculty.id))

    resp = client.put(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={"theme": "neon-glow"},
    )
    assert resp.status_code == 422


def test_settings_isolation_between_faculties(client: TestClient, db_session: Session):
    """6. Settings are strictly isolated between faculties."""
    faculty_a = _create_test_faculty(db_session, "faculty.a@dit.edu", "Faculty A")
    faculty_b = _create_test_faculty(db_session, "faculty.b@dit.edu", "Faculty B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    # A updates settings to dark mode
    client.put(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"theme": "dark"},
    )

    # B fetches settings; must remain light
    resp_b = client.get(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_b.status_code == 200
    assert resp_b.json()["theme"] == "light"


def test_cross_user_settings_manipulation_rejected(client: TestClient, db_session: Session):
    """Faculty A cannot alter Faculty B's settings by providing Faculty B's ID."""
    faculty_a = _create_test_faculty(db_session, "settings.cross.a@dit.edu", "Faculty Cross A")
    faculty_b = _create_test_faculty(db_session, "settings.cross.b@dit.edu", "Faculty Cross B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    # A tries to overwrite B's academic settings
    resp = client.put(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "faculty_id": str(faculty_b.id),
            "academic": {"defaultDifficulty": "hard", "defaultContentLanguage": "Spanish"},
        },
    )
    assert resp.status_code == 200

    # B's settings must remain default
    resp_b = client.get("/api/v1/faculty/settings", headers={"Authorization": f"Bearer {token_b}"})
    assert resp_b.status_code == 200
    assert resp_b.json()["academic"]["defaultDifficulty"] == "medium"
    assert resp_b.json()["academic"]["defaultContentLanguage"] == "English"


def test_patch_settings_endpoint(client: TestClient, db_session: Session):
    """PATCH /api/v1/faculty/settings works interchangeably with PUT."""
    faculty = _create_test_faculty(db_session, "settings.patch@dit.edu", "Prof. PatchSettings")
    token = create_access_token(subject=str(faculty.id))

    resp = client.patch(
        "/api/v1/faculty/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={"theme": "system"},
    )
    assert resp.status_code == 200
    assert resp.json()["theme"] == "system"

