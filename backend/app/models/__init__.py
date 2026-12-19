"""
SQLAlchemy Models Package.
"""
from app.models.base import BaseModel
from app.models.faculty import Faculty
from app.models.refresh_token import RefreshToken
from app.models.verification_token import VerificationToken
from app.models.faculty_settings import FacultySettings
from app.models.notification import Notification
from app.models.course import Course
from app.models.course_unit import CourseUnit
from app.models.topic import Topic
from app.models.course_outcome import CourseOutcome
from app.models.course_reference import CourseReference
from app.models.course_resource import CourseResource
from app.models.source_document import SourceDocument
from app.models.content import Content
from app.models.content_version import ContentVersion
from app.models.document_chunk import DocumentChunk

__all__ = [
    "BaseModel",
    "Faculty",
    "RefreshToken",
    "VerificationToken",
    "FacultySettings",
    "Notification",
    "Course",
    "CourseUnit",
    "Topic",
    "CourseOutcome",
    "CourseReference",
    "CourseResource",
    "SourceDocument",
    "Content",
    "ContentVersion",
    "DocumentChunk",
]
