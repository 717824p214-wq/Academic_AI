import uuid
import logging
from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy import select, func, and_, or_
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.content import Content
from app.models.content_version import ContentVersion
from app.models.course import Course
from app.schemas.content import (
    ContentCreate,
    ContentUpdate,
    ContentListItem,
    VALID_CONTENT_TYPES,
    VALID_STATUSES,
)

logger = logging.getLogger("edugen.content_service")

# Documented duplicate detection threshold (80% similarity)
DUPLICATE_SIMILARITY_THRESHOLD: float = 0.80


def normalize_text(text: Optional[str]) -> str:
    """
    Normalizes text for deterministic comparison:
    - Lowercase
    - Strip leading/trailing whitespace
    - Normalize repeated whitespace into single spaces
    """
    import re

    if not text:
        return ""
    lowered = text.lower()
    return re.sub(r"\s+", " ", lowered).strip()


def extract_comparable_text(data: Any) -> str:
    """
    Safely and recursively extracts textual content from JSON content_data.
    Excludes technical metadata keys like id, uuid, type, etc.
    """
    if isinstance(data, str):
        return data
    elif isinstance(data, dict):
        chunks = []
        for k, v in data.items():
            if str(k).lower() in {"id", "uuid", "key", "_id", "type", "contenttype"}:
                continue
            extracted = extract_comparable_text(v)
            if extracted:
                chunks.append(extracted)
        return " ".join(chunks)
    elif isinstance(data, (list, tuple, set)):
        chunks = [extract_comparable_text(x) for x in data]
        return " ".join(filter(None, chunks))
    return ""


def calculate_content_similarity(
    title1: str, body1: str, title2: str, body2: str
) -> float:
    """
    Computes a deterministic similarity score in [0.0, 1.0] comparing
    normalized titles and extracted content body.
    """
    from difflib import SequenceMatcher

    t1 = normalize_text(title1)
    t2 = normalize_text(title2)
    b1 = normalize_text(body1)
    b2 = normalize_text(body2)

    if not t1 and not t2 and not b1 and not b2:
        return 1.0

    title_ratio = SequenceMatcher(None, t1, t2).ratio() if (t1 or t2) else 1.0

    if b1 and b2:
        body_ratio = SequenceMatcher(None, b1, b2).ratio()
        # Weighted combination: 40% title + 60% body content
        combined = 0.4 * title_ratio + 0.6 * body_ratio
        if title_ratio >= 0.98 and body_ratio >= 0.70:
            return round(max(combined, 0.85), 4)
        return round(combined, 4)
    elif not b1 and not b2:
        # Neither has body content: base comparison exclusively on title
        return round(title_ratio, 4)
    else:
        # One has body and the other does not: title ratio with slight penalty
        return round(title_ratio * 0.75, 4)


# Whitelist of allowable sort attributes to prevent SQL injection
ALLOWED_SORT_FIELDS: Dict[str, Any] = {
    "created_at": Content.created_at,
    "createdAt": Content.created_at,
    "updated_at": Content.updated_at,
    "updatedAt": Content.updated_at,
    "title": Content.title,
    "content_type": Content.content_type,
    "contentType": Content.content_type,
    "status": Content.status,
    "difficulty": Content.difficulty,
    "bloom_level": Content.bloom_level,
    "bloomLevel": Content.bloom_level,
    "language": Content.language,
    "question_count": Content.question_count,
    "questionCount": Content.question_count,
    "version_number": Content.version_number,
    "versionNumber": Content.version_number,
}


class ContentService:
    """
    Business service layer managing faculty-owned academic Content records (B7-B).
    Enforces strict ownership checks across Faculty and Courses.
    Provides basic CRUD, listing with filters/pagination, and JSONB persistence.
    """

    def validate_course_ownership(self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID) -> Course:
        """
        Verifies that course exists and is owned by the authenticated faculty.
        Cross-faculty course association is strictly rejected with 404.
        """
        stmt = select(Course).where(Course.id == course_id)
        course = db.execute(stmt).scalar_one_or_none()
        if not course or course.faculty_id != faculty_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found or does not belong to authenticated faculty.",
            )
        return course

    def create_content(self, db: Session, faculty_id: uuid.UUID, payload: ContentCreate) -> Content:
        """
        Creates a new academic content record.
        Ensures faculty ownership and validates that course belongs to authenticated faculty.
        """
        try:
            course_uuid = uuid.UUID(payload.course_id)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid course UUID format.",
            )

        # Verify course belongs to this faculty (rejects cross-faculty course)
        self.validate_course_ownership(db, faculty_id, course_uuid)

        content = Content(
            faculty_id=faculty_id,
            course_id=course_uuid,
            title=payload.title,
            content_type=payload.content_type,
            status=payload.status or "draft",
            description=payload.description,
            difficulty=payload.difficulty,
            bloom_level=payload.bloom_level,
            language=payload.language or "English",
            question_count=payload.question_count,
            generation_config=payload.generation_config if payload.generation_config is not None else {},
            content_data=payload.content_data if payload.content_data is not None else {},
            version_number=payload.version_number or 1,
        )

        db.add(content)
        db.commit()
        db.refresh(content)
        logger.info(f"Created content {content.id} of type '{content.content_type}' for faculty {faculty_id}")
        return content

    def list_contents(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        search: Optional[str] = None,
        course_id: Optional[uuid.UUID] = None,
        content_type: Optional[str] = None,
        status_filter: Optional[str] = None,
        difficulty: Optional[str] = None,
        bloom_level: Optional[str] = None,
        language: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "created_at",
        sort_order: str = "desc",
    ) -> Tuple[List[ContentListItem], int]:
        """
        Lists content records strictly owned by the authenticated faculty member.
        Supports search over title and description, multi-field filtering,
        safe server-side sorting, and pagination.
        """
        filters = [Content.faculty_id == faculty_id]

        # Case-insensitive title and description search
        if search and search.strip():
            term = f"%{search.strip()}%"
            filters.append(
                or_(
                    Content.title.ilike(term),
                    Content.description.ilike(term),
                )
            )

        # Course association filter
        if course_id:
            filters.append(Content.course_id == course_id)

        # Content type filter
        if content_type and content_type.strip():
            ct = content_type.strip().lower().replace("-", "_")
            filters.append(Content.content_type == ct)

        # Status filter
        if status_filter and status_filter.strip():
            st = status_filter.strip().lower()
            filters.append(Content.status == st)

        # Difficulty filter (e.g. easy, medium, hard, mixed)
        if difficulty and difficulty.strip():
            filters.append(Content.difficulty.ilike(difficulty.strip()))

        # Bloom taxonomy level filter (e.g. Remember, Understand, Apply, Analyze, Evaluate, Create)
        if bloom_level and bloom_level.strip():
            filters.append(Content.bloom_level.ilike(bloom_level.strip()))

        # Language filter (e.g. English, Tamil)
        if language and language.strip():
            filters.append(Content.language.ilike(language.strip()))

        # Total count query matching all active filters
        count_stmt = select(func.count()).select_from(Content).where(and_(*filters))
        total = db.execute(count_stmt).scalar() or 0

        # Safe server-side sorting (protect against SQL injection / invalid column)
        sort_key = (sort_by or "created_at").strip()
        if sort_key not in ALLOWED_SORT_FIELDS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid sort field: '{sort_key}'. Allowed sort fields are: {', '.join(sorted(set(k for k in ALLOWED_SORT_FIELDS.keys() if '_' in k)))}.",
            )

        sort_col = ALLOWED_SORT_FIELDS[sort_key]
        order_dir = (sort_order or "desc").strip().lower()
        if order_dir == "asc":
            order_clause = sort_col.asc()
        else:
            order_clause = sort_col.desc()

        # Pagination calculations
        safe_page = max(1, page)
        safe_page_size = max(1, min(page_size, 100))
        offset = (safe_page - 1) * safe_page_size

        items_stmt = (
            select(Content)
            .where(and_(*filters))
            .order_by(order_clause)
            .offset(offset)
            .limit(safe_page_size)
        )
        contents = list(db.execute(items_stmt).scalars().all())

        items = [
            ContentListItem(
                id=str(c.id),
                facultyId=str(c.faculty_id),
                courseId=str(c.course_id),
                title=c.title,
                contentType=c.content_type,
                status=c.status,
                description=c.description,
                difficulty=c.difficulty,
                bloomLevel=c.bloom_level,
                language=c.language,
                questionCount=c.question_count,
                versionNumber=c.version_number or 1,
                createdAt=c.created_at.isoformat(),
                updatedAt=c.updated_at.isoformat(),
            )
            for c in contents
        ]

        return items, total

    def get_content_by_id(self, db: Session, faculty_id: uuid.UUID, content_id: uuid.UUID) -> Content:
        """
        Retrieves a single content record owned by the authenticated faculty.
        Returns 404 if content does not exist or belongs to another faculty.
        """
        stmt = select(Content).where(
            and_(Content.id == content_id, Content.faculty_id == faculty_id)
        )
        content = db.execute(stmt).scalar_one_or_none()
        if not content:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Content not found.",
            )
        return content

    def update_content(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
        payload: ContentUpdate,
    ) -> Content:
        """
        Updates an existing content record owned by the authenticated faculty.
        Verifies course ownership if course_id is changed.
        Supports updating JSONB fields (generation_config, content_data).
        """
        content = self.get_content_by_id(db, faculty_id, content_id)

        # If course_id is being updated, validate the new course
        if payload.course_id is not None:
            try:
                new_course_uuid = uuid.UUID(payload.course_id)
                self.validate_course_ownership(db, faculty_id, new_course_uuid)
                content.course_id = new_course_uuid
            except ValueError:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Invalid course UUID format.",
                )

        # Determine whether this update contains meaningful content changes requiring a historical snapshot
        meaningful_change = False
        if payload.title is not None and payload.title.strip() != content.title:
            meaningful_change = True
        elif payload.content_data is not None and payload.content_data != content.content_data:
            meaningful_change = True
        elif payload.generation_config is not None and payload.generation_config != content.generation_config:
            meaningful_change = True
        elif payload.description is not None and payload.description != content.description:
            meaningful_change = True
        elif payload.difficulty is not None and payload.difficulty != content.difficulty:
            meaningful_change = True
        elif payload.bloom_level is not None and payload.bloom_level != content.bloom_level:
            meaningful_change = True
        elif payload.status is not None and payload.status != content.status:
            meaningful_change = True
        elif payload.language is not None and payload.language != content.language:
            meaningful_change = True
        elif payload.question_count is not None and payload.question_count != content.question_count:
            meaningful_change = True
        elif payload.content_type is not None and payload.content_type != content.content_type:
            meaningful_change = True

        if meaningful_change:
            self.create_version_snapshot(db, content, faculty_id)
            if payload.version_number is None:
                content.version_number = (content.version_number or 1) + 1

        if payload.title is not None:
            content.title = payload.title.strip()

        if payload.content_type is not None:
            content.content_type = payload.content_type

        if payload.status is not None:
            content.status = payload.status

        if payload.description is not None:
            content.description = payload.description

        if payload.difficulty is not None:
            content.difficulty = payload.difficulty

        if payload.bloom_level is not None:
            content.bloom_level = payload.bloom_level

        if payload.language is not None:
            content.language = payload.language

        if payload.question_count is not None:
            content.question_count = payload.question_count

        if payload.generation_config is not None:
            content.generation_config = payload.generation_config

        effective_type = payload.content_type or content.content_type
        if payload.content_data is not None:
            if effective_type == "mcq":
                from app.schemas.content import validate_mcq_payload
                content.content_data = validate_mcq_payload(payload.content_data)
            elif effective_type == "assessment":
                from app.schemas.content import validate_assessment_payload
                content.content_data = validate_assessment_payload(payload.content_data)
            elif effective_type == "activity":
                from app.schemas.content import validate_activity_payload
                content.content_data = validate_activity_payload(payload.content_data)
            elif effective_type == "learning_material":
                from app.schemas.content import validate_learning_material_payload
                content.content_data = validate_learning_material_payload(payload.content_data)
            else:
                content.content_data = payload.content_data
        elif payload.content_type is not None and payload.content_type != content.content_type:
            if content.content_data:
                if payload.content_type == "mcq":
                    from app.schemas.content import validate_mcq_payload
                    content.content_data = validate_mcq_payload(content.content_data)
                elif payload.content_type == "assessment":
                    from app.schemas.content import validate_assessment_payload
                    content.content_data = validate_assessment_payload(content.content_data)
                elif payload.content_type == "activity":
                    from app.schemas.content import validate_activity_payload
                    content.content_data = validate_activity_payload(content.content_data)
                elif payload.content_type == "learning_material":
                    from app.schemas.content import validate_learning_material_payload
                    content.content_data = validate_learning_material_payload(content.content_data)

        if payload.version_number is not None:
            content.version_number = payload.version_number

        db.commit()
        db.refresh(content)
        logger.info(f"Updated content {content.id} (version {content.version_number}) for faculty {faculty_id}")
        return content

    def create_version_snapshot(
        self,
        db: Session,
        content: Content,
        created_by: uuid.UUID,
    ) -> ContentVersion:
        """
        Creates an immutable historical snapshot of the current state of a Content record
        before a meaningful update. Uses the current content.version_number for the snapshot record.
        """
        snapshot = ContentVersion(
            id=uuid.uuid4(),
            content_id=content.id,
            created_by=created_by,
            version_number=content.version_number or 1,
            title=content.title,
            status=content.status,
            description=content.description,
            difficulty=content.difficulty,
            bloom_level=content.bloom_level,
            language=content.language,
            question_count=content.question_count,
            generation_config=dict(content.generation_config or {}),
            content_data=dict(content.content_data or {}),
        )
        db.add(snapshot)
        db.flush()
        logger.info(f"Created version snapshot {snapshot.version_number} for content {content.id}")
        return snapshot

    def list_content_versions(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
    ) -> Tuple[List[ContentVersion], Content]:
        """
        Lists all historical versions for a content item strictly owned by the authenticated faculty.
        Returns 404 if the content record does not exist or belongs to another faculty.
        """
        content = self.get_content_by_id(db, faculty_id, content_id)
        stmt = (
            select(ContentVersion)
            .where(ContentVersion.content_id == content.id)
            .order_by(ContentVersion.version_number.desc())
        )
        versions = list(db.execute(stmt).scalars().all())
        return versions, content

    def get_content_version(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
        version_number: int,
    ) -> ContentVersion:
        """
        Retrieves a specific historical version for a content item owned by the authenticated faculty.
        Returns 404 if content or version does not exist, or belongs to another faculty.
        """
        content = self.get_content_by_id(db, faculty_id, content_id)
        stmt = (
            select(ContentVersion)
            .where(
                and_(
                    ContentVersion.content_id == content.id,
                    ContentVersion.version_number == version_number,
                )
            )
        )
        version = db.execute(stmt).scalar_one_or_none()
        if not version:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Version {version_number} not found for this content.",
            )
        return version

    def restore_version(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        content_id: uuid.UUID,
        version_number: int,
    ) -> Content:
        """
        Restores a historical version into the active content state.
        
        Behavior:
        1. Enforces faculty ownership of the Content.
        2. Retrieves the requested historical version (raises 404 if not found).
        3. Creates a snapshot of current Content state before restoring.
        4. Applies the historical version's fields into the current Content.
        5. Increments current Content version_number.
        6. Keeps historical version unmodified.
        7. Preserves faculty ownership.
        """
        # 1 & 2. Verify content ownership and retrieve historical version
        content = self.get_content_by_id(db, faculty_id, content_id)
        version = self.get_content_version(db, faculty_id, content_id, version_number)

        # 3. Snapshot current state before restoring
        self.create_version_snapshot(db, content, faculty_id)

        # 4. Apply historical version fields into current Content
        content.title = version.title
        content.description = version.description
        content.difficulty = version.difficulty
        content.bloom_level = version.bloom_level
        content.language = version.language
        content.question_count = version.question_count
        content.status = version.status
        content.generation_config = dict(version.generation_config or {})
        content.content_data = dict(version.content_data or {})
        if hasattr(version, "content_type") and getattr(version, "content_type", None):
            content.content_type = getattr(version, "content_type")

        # 5. Increment version number
        content.version_number = (content.version_number or 1) + 1

        db.commit()
        db.refresh(content)
        logger.info(
            f"Restored content {content.id} from version {version_number} to new version {content.version_number}"
        )
        return content

    def delete_content(self, db: Session, faculty_id: uuid.UUID, content_id: uuid.UUID) -> bool:
        """
        Deletes a content record owned by authenticated faculty.
        Returns 404 if content does not exist or belongs to another faculty.
        """
        content = self.get_content_by_id(db, faculty_id, content_id)
        db.delete(content)
        db.commit()
        logger.info(f"Deleted content {content_id} for faculty {faculty_id}")
        return True

    def check_duplicate(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        content_type: str,
        title: str,
        content_data: Optional[Dict[str, Any]] = None,
        exclude_content_id: Optional[uuid.UUID] = None,
    ) -> Tuple[bool, float, Optional[str], Optional[str]]:
        """
        Checks whether proposed content is likely a duplicate of an existing content item
        owned by the authenticated faculty within the specified course and content_type.
        
        Enforces strict faculty isolation:
        - Only queries and compares against content owned by faculty_id.
        - Never compares against or leaks another faculty's content.
        - Uses deterministic string and JSON content normalization.
        
        Threshold: DUPLICATE_SIMILARITY_THRESHOLD = 0.80
        
        Returns:
            Tuple of (is_duplicate, similarity_score, matched_content_id, matched_title)
        """
        # Validate course ownership
        self.validate_course_ownership(db, faculty_id, course_id)

        normalized_ct = content_type.strip().lower().replace("-", "_")

        # Query candidates strictly owned by the authenticated faculty in the given course and content_type
        stmt = (
            select(Content)
            .where(
                and_(
                    Content.faculty_id == faculty_id,
                    Content.course_id == course_id,
                    Content.content_type == normalized_ct,
                )
            )
        )
        candidates = list(db.execute(stmt).scalars().all())

        if not candidates:
            return False, 0.0, None, None

        proposed_body = extract_comparable_text(content_data or {})

        best_score = 0.0
        best_candidate: Optional[Content] = None

        for candidate in candidates:
            if exclude_content_id and candidate.id == exclude_content_id:
                continue
            candidate_body = extract_comparable_text(candidate.content_data or {})
            score = calculate_content_similarity(
                title1=title,
                body1=proposed_body,
                title2=candidate.title,
                body2=candidate_body,
            )
            if score > best_score:
                best_score = score
                best_candidate = candidate

        if best_candidate and best_score >= DUPLICATE_SIMILARITY_THRESHOLD:
            return True, best_score, str(best_candidate.id), best_candidate.title

        return False, best_score, None, None


content_service = ContentService()
