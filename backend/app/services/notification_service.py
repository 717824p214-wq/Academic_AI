import logging
import uuid
from datetime import datetime, timezone
from typing import Tuple, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, func, update, delete
from fastapi import HTTPException, status

from app.models.notification import Notification

logger = logging.getLogger("edugen.notifications")


class NotificationService:
    """
    Manages notifications scoped to authenticated faculty members.
    Provides extensible methods for Module B3 and future event triggers (B4, B7, B14, etc.).
    """

    def create_notification(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        title: str,
        message: str,
        type: str = "info",
        action_url: Optional[str] = None,
        action_label: Optional[str] = None,
    ) -> Notification:
        """
        Creates and persists a new notification for a specific faculty member.
        """
        notification = Notification(
            faculty_id=faculty_id,
            title=title.strip(),
            message=message.strip(),
            type=type.strip() if type else "info",
            is_read=False,
            action_url=action_url.strip() if action_url else None,
            action_label=action_label.strip() if action_label else None,
        )
        db.add(notification)
        db.commit()
        db.refresh(notification)
        logger.info("Notification created for faculty %s: '%s'", faculty_id, title)
        return notification

    def list_notifications(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        page: int = 1,
        page_size: int = 20,
        unread_only: bool = False,
    ) -> Tuple[List[Notification], int, int]:
        """
        Retrieves paginated notifications scoped to the given faculty.
        Returns: (items, total_count, unread_count)
        """
        # Ensure positive pagination bounds
        safe_page = max(1, page)
        safe_page_size = min(max(1, page_size), 100)
        offset = (safe_page - 1) * safe_page_size

        # Base query scoped strictly to authenticated faculty
        base_stmt = select(Notification).where(Notification.faculty_id == faculty_id)
        if unread_only:
            base_stmt = base_stmt.where(Notification.is_read == False)  # noqa: E712

        # Total count
        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = db.scalar(count_stmt) or 0

        # Unread count (always total unread for faculty badge)
        unread_stmt = select(func.count()).select_from(Notification).where(
            Notification.faculty_id == faculty_id,
            Notification.is_read == False,  # noqa: E712
        )
        unread_count = db.scalar(unread_stmt) or 0

        # Ordered items
        query = (
            base_stmt.order_by(Notification.created_at.desc())
            .offset(offset)
            .limit(safe_page_size)
        )
        items = list(db.execute(query).scalars().all())

        return items, total, unread_count

    def get_unread_count(self, db: Session, faculty_id: uuid.UUID) -> int:
        """
        Returns the number of unread notifications for a faculty member.
        """
        stmt = select(func.count()).select_from(Notification).where(
            Notification.faculty_id == faculty_id,
            Notification.is_read == False,  # noqa: E712
        )
        return db.scalar(stmt) or 0

    def mark_as_read(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        notification_id: uuid.UUID,
    ) -> Notification:
        """
        Marks a specific notification as read.
        Enforces strict faculty ownership; returns 404 if not found or belongs to another user.
        """
        stmt = select(Notification).where(
            Notification.id == notification_id,
            Notification.faculty_id == faculty_id,
        )
        notification = db.execute(stmt).scalar_one_or_none()
        if not notification:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found.",
            )

        if not notification.is_read:
            now = datetime.now(timezone.utc)
            notification.is_read = True
            notification.read_at = now
            db.commit()
            db.refresh(notification)

        return notification

    def mark_all_as_read(self, db: Session, faculty_id: uuid.UUID) -> int:
        """
        Marks all unread notifications for the faculty member as read.
        Returns the count of updated records.
        """
        now = datetime.now(timezone.utc)
        stmt = (
            update(Notification)
            .where(
                Notification.faculty_id == faculty_id,
                Notification.is_read == False,  # noqa: E712
            )
            .values(is_read=True, read_at=now)
        )
        result = db.execute(stmt)
        db.commit()
        updated_count = result.rowcount
        logger.info("Marked %d notifications as read for faculty %s", updated_count, faculty_id)
        return updated_count

    def delete_notification(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        notification_id: uuid.UUID,
    ) -> bool:
        """
        Deletes a notification belonging to the authenticated faculty member.
        """
        stmt = select(Notification).where(
            Notification.id == notification_id,
            Notification.faculty_id == faculty_id,
        )
        notification = db.execute(stmt).scalar_one_or_none()
        if not notification:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found.",
            )

        db.delete(notification)
        db.commit()
        return True


notification_service = NotificationService()
