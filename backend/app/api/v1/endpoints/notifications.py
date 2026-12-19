import logging
import uuid
from typing import Dict, Any
from fastapi import APIRouter, Depends, Query, Path, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.notification import (
    NotificationResponse,
    NotificationListResponse,
    UnreadCountResponse,
    MarkAllReadResponse,
)
from app.services.notification_service import notification_service

logger = logging.getLogger("edugen.notification_endpoints")

router = APIRouter(prefix="/notifications", tags=["Faculty Notifications"])


@router.get(
    "",
    response_model=NotificationListResponse,
    summary="List Faculty Notifications",
    description="Retrieves a paginated list of notifications scoped strictly to the authenticated faculty.",
)
def list_notifications(
    page: int = Query(1, ge=1, description="Page number starting at 1"),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize", description="Items per page"),
    unread_only: bool = Query(False, alias="unreadOnly", description="Filter to only unread notifications"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> NotificationListResponse:
    """
    Returns notifications for the current faculty member with pagination and unread counts.
    """
    items, total, unread_count = notification_service.list_notifications(
        db=db,
        faculty_id=current_faculty.id,
        page=page,
        page_size=page_size,
        unread_only=unread_only,
    )
    return NotificationListResponse(
        items=[NotificationResponse.from_orm_notification(item) for item in items],
        total=total,
        page=page,
        pageSize=page_size,
        unreadCount=unread_count,
    )


@router.get(
    "/unread-count",
    response_model=UnreadCountResponse,
    summary="Get Unread Notifications Count",
    description="Returns the total count of unread notifications for badge indicators.",
)
def get_unread_count(
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> UnreadCountResponse:
    """
    Returns unread notification badge count.
    """
    count = notification_service.get_unread_count(db, current_faculty.id)
    return UnreadCountResponse(count=count)


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationResponse,
    summary="Mark Notification as Read",
    description="Marks a specific notification as read. Enforces strict faculty ownership.",
)
@router.put(
    "/{notification_id}/read",
    response_model=NotificationResponse,
    include_in_schema=False,
)
def mark_notification_as_read(
    notification_id: uuid.UUID = Path(..., description="Notification UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> NotificationResponse:
    """
    Marks a single notification as read. Idempotent if already read.
    """
    notification = notification_service.mark_as_read(db, current_faculty.id, notification_id)
    return NotificationResponse.from_orm_notification(notification)


@router.patch(
    "/read-all",
    response_model=MarkAllReadResponse,
    summary="Mark All Notifications as Read",
    description="Marks all unread notifications for the authenticated faculty as read.",
)
@router.post(
    "/read-all",
    response_model=MarkAllReadResponse,
    include_in_schema=False,
)
def mark_all_notifications_as_read(
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> MarkAllReadResponse:
    """
    Marks all notifications for current faculty as read in a single batch operation.
    """
    count = notification_service.mark_all_as_read(db, current_faculty.id)
    return MarkAllReadResponse(
        success=True,
        updatedCount=count,
        message=f"Marked {count} notifications as read.",
    )


@router.delete(
    "/{notification_id}",
    summary="Delete Notification",
    description="Deletes a notification belonging to the current faculty member.",
)
def delete_notification(
    notification_id: uuid.UUID = Path(..., description="Notification UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Deletes a notification item.
    """
    notification_service.delete_notification(db, current_faculty.id, notification_id)
    return {"success": True, "message": "Notification deleted successfully."}
