from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class NotificationResponse(BaseModel):
    """
    Safe notification item response schema.
    Compatible with NotificationItem in src/types/notification.ts.
    """
    id: str
    title: str
    message: str
    type: str  # 'info' | 'success' | 'warning' | 'system'
    read: bool
    isRead: bool
    readAt: Optional[str] = None
    createdAt: str
    actionUrl: Optional[str] = None
    actionLabel: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

    @classmethod
    def from_orm_notification(cls, notif) -> "NotificationResponse":
        return cls(
            id=str(notif.id),
            title=notif.title,
            message=notif.message,
            type=notif.type,
            read=notif.is_read,
            isRead=notif.is_read,
            readAt=notif.read_at.isoformat() if notif.read_at else None,
            createdAt=notif.created_at.isoformat() if isinstance(notif.created_at, datetime) else str(notif.created_at),
            actionUrl=notif.action_url,
            actionLabel=notif.action_label,
        )


class NotificationListResponse(BaseModel):
    """
    Paginated list of notifications scoped to the authenticated faculty.
    """
    items: List[NotificationResponse]
    total: int
    page: int
    pageSize: int = Field(..., alias="pageSize")
    unreadCount: int = Field(..., alias="unreadCount")

    model_config = ConfigDict(populate_by_name=True)


class UnreadCountResponse(BaseModel):
    """
    Simple unread notifications count for badge indicators.
    """
    count: int


class MarkAllReadResponse(BaseModel):
    """
    Response returned when all unread notifications are marked as read.
    """
    success: bool = True
    updatedCount: int = Field(..., alias="updatedCount")
    message: str


class NotificationCreateRequest(BaseModel):
    """
    Payload schema for creating notifications (used by notification service and future modules).
    """
    title: str = Field(..., min_length=1, max_length=255)
    message: str = Field(..., min_length=1)
    type: str = Field(default="info")
    action_url: Optional[str] = Field(None, alias="actionUrl")
    action_label: Optional[str] = Field(None, alias="actionLabel")

    model_config = ConfigDict(populate_by_name=True)
