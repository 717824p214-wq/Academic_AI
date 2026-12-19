import logging
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.faculty import Faculty
from app.models.faculty_settings import FacultySettings
from app.schemas.faculty import FacultyProfileUpdateRequest, FacultySettingsUpdateRequest

logger = logging.getLogger("edugen.faculty_service")


class FacultyService:
    """
    Manages faculty profile updates and persistent workspace settings.
    """

    def update_profile(
        self,
        db: Session,
        faculty: Faculty,
        payload: FacultyProfileUpdateRequest,
    ) -> Faculty:
        """
        Updates allowed profile fields for the authenticated faculty member.
        Institutional email, employee faculty_id, and accreditation status are strictly immutable.
        """
        now = datetime.now(timezone.utc)
        update_data = payload.model_dump(exclude_unset=True)

        # Map camelCase or snake_case
        if "full_name" in update_data and update_data["full_name"]:
            faculty.full_name = update_data["full_name"]
        if "contact_email" in update_data:
            faculty.contact_email = update_data["contact_email"]
        if "phone" in update_data:
            faculty.phone = update_data["phone"]
        if "department" in update_data and update_data["department"]:
            faculty.department = update_data["department"]
        if "designation" in update_data and update_data["designation"]:
            faculty.designation = update_data["designation"]
        if "avatar" in update_data:
            faculty.avatar = update_data["avatar"]

        faculty.updated_at = now
        db.commit()
        db.refresh(faculty)

        logger.info("Updated profile for faculty %s (%s)", faculty.id, faculty.institutional_email)
        return faculty

    def get_or_create_settings(self, db: Session, faculty_id: uuid.UUID) -> FacultySettings:
        """
        Retrieves the faculty's settings, or initializes default settings if not already present.
        """
        stmt = select(FacultySettings).where(FacultySettings.faculty_id == faculty_id)
        settings = db.execute(stmt).scalar_one_or_none()

        if not settings:
            settings = FacultySettings(
                faculty_id=faculty_id,
                theme="light",
                email_notifications=True,
                content_generation_notifications=True,
                assessment_notifications=True,
                system_notifications=True,
                default_difficulty="medium",
                default_content_language="English",
                default_question_style="bloom-aligned",
                enable_bloom_taxonomy_tags=True,
                auto_save_drafts=True,
            )
            db.add(settings)
            db.commit()
            db.refresh(settings)
            logger.info("Initialized default settings for faculty %s", faculty_id)

        return settings

    def update_settings(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        payload: FacultySettingsUpdateRequest,
    ) -> FacultySettings:
        """
        Updates persistent faculty workspace settings and preferences.
        """
        settings = self.get_or_create_settings(db, faculty_id)
        now = datetime.now(timezone.utc)

        if payload.theme is not None:
            settings.theme = payload.theme

        # Nested notification preferences
        if payload.notifications is not None:
            notifs = payload.notifications
            if "emailNotifications" in notifs or "email_notifications" in notifs:
                settings.email_notifications = bool(notifs.get("emailNotifications", notifs.get("email_notifications")))
            if "contentGenerationNotifications" in notifs or "content_generation_notifications" in notifs:
                settings.content_generation_notifications = bool(notifs.get("contentGenerationNotifications", notifs.get("content_generation_notifications")))
            if "assessmentNotifications" in notifs or "assessment_notifications" in notifs:
                settings.assessment_notifications = bool(notifs.get("assessmentNotifications", notifs.get("assessment_notifications")))
            if "systemNotifications" in notifs or "system_notifications" in notifs:
                settings.system_notifications = bool(notifs.get("systemNotifications", notifs.get("system_notifications")))

        # Nested academic preferences
        if payload.academic is not None:
            acad = payload.academic
            if "defaultDifficulty" in acad or "default_difficulty" in acad:
                settings.default_difficulty = str(acad.get("defaultDifficulty", acad.get("default_difficulty")))
            if "defaultContentLanguage" in acad or "default_content_language" in acad:
                settings.default_content_language = str(acad.get("defaultContentLanguage", acad.get("default_content_language")))
            if "defaultQuestionStyle" in acad or "default_question_style" in acad:
                settings.default_question_style = str(acad.get("defaultQuestionStyle", acad.get("default_question_style")))
            if "enableBloomTaxonomyTags" in acad or "enable_bloom_taxonomy_tags" in acad:
                settings.enable_bloom_taxonomy_tags = bool(acad.get("enableBloomTaxonomyTags", acad.get("enable_bloom_taxonomy_tags")))
            if "autoSaveDrafts" in acad or "auto_save_drafts" in acad:
                settings.auto_save_drafts = bool(acad.get("autoSaveDrafts", acad.get("auto_save_drafts")))

        settings.updated_at = now
        db.commit()
        db.refresh(settings)

        logger.info("Updated settings for faculty %s", faculty_id)
        return settings


faculty_service = FacultyService()
