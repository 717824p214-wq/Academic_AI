import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.services.notification_service import notification_service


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


def test_notification_creation_and_listing(client: TestClient, db_session: Session):
    """1. Notification can be created via service and listed by authenticated faculty."""
    faculty = _create_test_faculty(db_session, "notif.user1@dit.edu", "Prof. Notif1")
    token = create_access_token(subject=str(faculty.id))

    # Create 3 notifications via service
    notification_service.create_notification(
        db_session,
        faculty_id=faculty.id,
        title="Welcome to EduGen",
        message="Your academic faculty account has been verified.",
        type="success",
        action_url="/courses",
    )
    notification_service.create_notification(
        db_session,
        faculty_id=faculty.id,
        title="Syllabus Review Scheduled",
        message="Department board meeting on Friday.",
        type="info",
    )

    resp = client.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2
    assert data["unreadCount"] == 2
    assert data["items"][0]["title"] == "Syllabus Review Scheduled"
    assert data["items"][0]["read"] is False
    assert data["items"][0]["isRead"] is False


def test_notification_pagination(client: TestClient, db_session: Session):
    """2. Pagination parameters limit and slice results correctly."""
    faculty = _create_test_faculty(db_session, "notif.page@dit.edu", "Prof. Pagination")
    token = create_access_token(subject=str(faculty.id))

    for i in range(5):
        notification_service.create_notification(
            db_session,
            faculty_id=faculty.id,
            title=f"Notification #{i+1}",
            message=f"Message body {i+1}",
        )

    # Fetch page 1 with page_size=2
    resp_p1 = client.get(
        "/api/v1/notifications?page=1&pageSize=2",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_p1.status_code == 200
    d1 = resp_p1.json()
    assert len(d1["items"]) == 2
    assert d1["total"] == 5
    assert d1["page"] == 1
    assert d1["pageSize"] == 2

    # Fetch page 3 with page_size=2 (should have 1 item)
    resp_p3 = client.get(
        "/api/v1/notifications?page=3&pageSize=2",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_p3.status_code == 200
    d3 = resp_p3.json()
    assert len(d3["items"]) == 1


def test_unread_count_endpoint(client: TestClient, db_session: Session):
    """3. Unread count endpoint returns accurate count."""
    faculty = _create_test_faculty(db_session, "notif.unread@dit.edu", "Prof. Unread")
    token = create_access_token(subject=str(faculty.id))

    notif1 = notification_service.create_notification(
        db_session, faculty.id, "Title 1", "Body 1"
    )
    notification_service.create_notification(
        db_session, faculty.id, "Title 2", "Body 2"
    )

    resp = client.get(
        "/api/v1/notifications/unread-count",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["count"] == 2

    # Mark 1 as read
    notification_service.mark_as_read(db_session, faculty.id, notif1.id)

    resp2 = client.get(
        "/api/v1/notifications/unread-count",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp2.status_code == 200
    assert resp2.json()["count"] == 1


def test_mark_as_read(client: TestClient, db_session: Session):
    """4 & 5. Mark as read updates state and is idempotent."""
    faculty = _create_test_faculty(db_session, "notif.mark@dit.edu", "Prof. Mark")
    token = create_access_token(subject=str(faculty.id))

    notif = notification_service.create_notification(
        db_session, faculty.id, "Mark Test", "Body"
    )

    resp = client.patch(
        f"/api/v1/notifications/{notif.id}/read",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["read"] is True
    assert data["isRead"] is True
    assert data["readAt"] is not None

    # Idempotent second call
    resp_again = client.patch(
        f"/api/v1/notifications/{notif.id}/read",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_again.status_code == 200
    assert resp_again.json()["read"] is True


def test_mark_all_as_read(client: TestClient, db_session: Session):
    """6. Mark all as read updates all unread notifications in batch."""
    faculty = _create_test_faculty(db_session, "notif.all@dit.edu", "Prof. MarkAll")
    token = create_access_token(subject=str(faculty.id))

    for i in range(3):
        notification_service.create_notification(
            db_session, faculty.id, f"Alert {i}", "Alert text"
        )

    resp = client.patch(
        "/api/v1/notifications/read-all",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["updatedCount"] == 3

    # Verify unread count is now 0
    resp_count = client.get(
        "/api/v1/notifications/unread-count",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_count.json()["count"] == 0


def test_notification_ownership_isolation(client: TestClient, db_session: Session):
    """7. Faculty A cannot access or mark as read Faculty B's notification."""
    faculty_a = _create_test_faculty(db_session, "owner.a@dit.edu", "Owner A")
    faculty_b = _create_test_faculty(db_session, "owner.b@dit.edu", "Owner B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    # Create notification for Faculty B
    notif_b = notification_service.create_notification(
        db_session, faculty_b.id, "Confidential B", "Private note"
    )

    # Faculty A attempts to mark B's notification as read
    resp_hack = client.patch(
        f"/api/v1/notifications/{notif_b.id}/read",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert resp_hack.status_code == 404

    # Faculty A attempts to delete B's notification
    resp_delete = client.delete(
        f"/api/v1/notifications/{notif_b.id}",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert resp_delete.status_code == 404

    # Faculty A listing does not show B's notifications
    resp_list_a = client.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert resp_list_a.status_code == 200
    assert resp_list_a.json()["total"] == 0


def test_delete_notification(client: TestClient, db_session: Session):
    """8. Faculty can delete own notification."""
    faculty = _create_test_faculty(db_session, "notif.del@dit.edu", "Prof. Delete")
    token = create_access_token(subject=str(faculty.id))

    notif = notification_service.create_notification(
        db_session, faculty.id, "To Delete", "Will be removed"
    )

    resp = client.delete(
        f"/api/v1/notifications/{notif.id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True

    # Listing should now be empty
    resp_list = client.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_list.json()["total"] == 0


def test_unauthenticated_notification_request_returns_401(client: TestClient):
    """9. Unauthenticated requests to notifications endpoints return 401."""
    assert client.get("/api/v1/notifications").status_code == 401
    assert client.get("/api/v1/notifications/unread-count").status_code == 401
    assert client.patch(f"/api/v1/notifications/{uuid.uuid4()}/read").status_code == 401
    assert client.patch("/api/v1/notifications/read-all").status_code == 401
    assert client.delete(f"/api/v1/notifications/{uuid.uuid4()}").status_code == 401


def test_notification_ordering_newest_first(client: TestClient, db_session: Session):
    """Notification listing orders newest notifications first."""
    faculty = _create_test_faculty(db_session, "notif.order@dit.edu", "Prof. Order")
    token = create_access_token(subject=str(faculty.id))

    n1 = notification_service.create_notification(db_session, faculty.id, "First Older", "Older msg")
    n2 = notification_service.create_notification(db_session, faculty.id, "Second Newer", "Newer msg")

    resp = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) == 2
    assert items[0]["title"] == "Second Newer"
    assert items[1]["title"] == "First Older"


def test_read_at_behavior_lifecycle(client: TestClient, db_session: Session):
    """read_at is None initially, and set to timestamp when read."""
    faculty = _create_test_faculty(db_session, "notif.readat@dit.edu", "Prof. ReadAt")
    token = create_access_token(subject=str(faculty.id))

    notif = notification_service.create_notification(db_session, faculty.id, "Timestamp Check", "Check read_at")
    assert notif.is_read is False
    assert notif.read_at is None

    resp = client.patch(f"/api/v1/notifications/{notif.id}/read", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json()["read"] is True
    assert resp.json()["readAt"] is not None


def test_cross_user_mark_all_as_read_isolation(client: TestClient, db_session: Session):
    """Faculty A mark-all-as-read does NOT affect Faculty B's unread notifications."""
    faculty_a = _create_test_faculty(db_session, "batch.a@dit.edu", "Batch A")
    faculty_b = _create_test_faculty(db_session, "batch.b@dit.edu", "Batch B")

    token_a = create_access_token(subject=str(faculty_a.id))
    token_b = create_access_token(subject=str(faculty_b.id))

    notification_service.create_notification(db_session, faculty_a.id, "A1", "Msg A1")
    notification_service.create_notification(db_session, faculty_a.id, "A2", "Msg A2")
    notification_service.create_notification(db_session, faculty_b.id, "B1", "Msg B1")

    # Faculty A marks all read
    resp_a = client.patch("/api/v1/notifications/read-all", headers={"Authorization": f"Bearer {token_a}"})
    assert resp_a.status_code == 200
    assert resp_a.json()["updatedCount"] == 2

    # Faculty B's unread count must remain 1
    resp_b = client.get("/api/v1/notifications/unread-count", headers={"Authorization": f"Bearer {token_b}"})
    assert resp_b.status_code == 200
    assert resp_b.json()["count"] == 1


def test_notification_service_direct_methods(db_session: Session):
    """Direct unit testing of NotificationService methods."""
    faculty = _create_test_faculty(db_session, "service.direct@dit.edu", "Service Direct")

    # 1. create_notification
    n = notification_service.create_notification(
        db_session,
        faculty_id=faculty.id,
        title="Direct Service Test",
        message="Created directly via service",
        type="warning",
        action_url="/settings",
        action_label="Configure",
    )
    assert n.id is not None
    assert n.title == "Direct Service Test"
    assert n.is_read is False

    # 2. get_unread_count
    unread = notification_service.get_unread_count(db_session, faculty.id)
    assert unread == 1

    # 3. list_notifications
    items, total, unread_count = notification_service.list_notifications(db_session, faculty.id)
    assert total == 1
    assert unread_count == 1
    assert len(items) == 1

    # 4. mark_as_read
    updated_n = notification_service.mark_as_read(db_session, faculty.id, n.id)
    assert updated_n.is_read is True
    assert updated_n.read_at is not None

    # 5. mark_all_as_read
    count = notification_service.mark_all_as_read(db_session, faculty.id)
    assert count == 0  # Already read

    # 6. delete_notification
    deleted = notification_service.delete_notification(db_session, faculty.id, n.id)
    assert deleted is True
    assert notification_service.get_unread_count(db_session, faculty.id) == 0

