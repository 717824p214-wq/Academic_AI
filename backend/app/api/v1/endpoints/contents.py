import logging
import uuid
from typing import Optional
from fastapi import (
    APIRouter,
    Depends,
    Query,
    Path,
    status,
    HTTPException,
)
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.content import (
    ContentCreate,
    ContentUpdate,
    ContentResponse,
    ContentListResponse,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    ContentVersionResponse,
    ContentVersionListResponse,
)
from app.schemas.common import PaginationMeta
from app.schemas.canonical_question import (
    QuestionPaperResponse,
    AnswerKeyResponse,
    QuestionAnswerSyncValidationResult,
    QuestionDuplicateCheckRequest,
    QuestionDuplicateCheckResponse,
)
from app.services.content_service import content_service
from app.services.canonical_question_service import canonical_question_service

logger = logging.getLogger("edugen.content_endpoints")

router = APIRouter(prefix="/contents", tags=["Content Database & CRUD"])


@router.post(
    "",
    response_model=ContentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Academic Content Record",
    description="Creates a new academic content item (MCQ, Assessment, Activity, Learning Material) owned by authenticated faculty.",
)
def create_content(
    payload: ContentCreate,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentResponse:
    """
    Creates a new content item.
    Enforces faculty ownership and validates that course belongs to the authenticated faculty.
    """
    try:
        content = content_service.create_content(db, current_faculty.id, payload)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    return ContentResponse.from_orm_content(content)


@router.get(
    "",
    response_model=ContentListResponse,
    summary="List Faculty Content Items",
    description="Returns a paginated list of content items owned by the authenticated faculty with search, filters, and safe sorting.",
)
def list_contents(
    search: Optional[str] = Query(None, description="Search title and description using case-insensitive matching"),
    course_id: Optional[str] = Query(None, alias="courseId", description="Filter by course UUID"),
    content_type: Optional[str] = Query(None, alias="contentType", description="Filter by content type: mcq, assessment, activity, learning_material"),
    status: Optional[str] = Query(None, description="Filter by status: draft, generated, approved"),
    difficulty: Optional[str] = Query(None, description="Filter by difficulty: easy, medium, hard, mixed"),
    bloom_level: Optional[str] = Query(None, alias="bloomLevel", description="Filter by Bloom taxonomy level"),
    language: Optional[str] = Query(None, description="Filter by language: English, Tamil"),
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize", description="Items per page"),
    sort_by: str = Query("created_at", alias="sortBy", description="Field to sort by"),
    sort_order: str = Query("desc", alias="sortOrder", description="Sort order: asc or desc"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentListResponse:
    """
    Lists content items for authenticated faculty member.
    Supports search across title and description, filtering by course_id, content_type,
    status, difficulty, bloom_level, language, with safe server-side sorting and pagination.
    """
    parsed_course_id: Optional[uuid.UUID] = None
    if course_id and course_id.strip():
        try:
            parsed_course_id = uuid.UUID(course_id.strip())
        except ValueError:
            raise HTTPException(status_code=422, detail="Invalid course UUID format.")

    items, total = content_service.list_contents(
        db=db,
        faculty_id=current_faculty.id,
        search=search,
        course_id=parsed_course_id,
        content_type=content_type,
        status_filter=status,
        difficulty=difficulty,
        bloom_level=bloom_level,
        language=language,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order,
    )

    total_pages = (total + page_size - 1) // page_size if total > 0 else 0

    return ContentListResponse(
        items=items,
        total=total,
        page=page,
        pageSize=page_size,
        totalPages=total_pages,
        pagination=PaginationMeta(
            page=page,
            page_size=page_size,
            total_items=total,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_prev=page > 1,
        ),
    )


@router.post(
    "/check-duplicate",
    response_model=DuplicateCheckResponse,
    status_code=status.HTTP_200_OK,
    summary="Check Content for Potential Duplicates",
    description="Deterministically checks whether proposed academic content is likely a duplicate of existing content owned by authenticated faculty.",
)
def check_duplicate_content(
    payload: DuplicateCheckRequest,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> DuplicateCheckResponse:
    """
    Checks for duplicates against faculty's existing items in the specified course and content_type.
    Uses deterministic text extraction and similarity comparison.
    """
    try:
        course_uuid = uuid.UUID(payload.course_id.strip())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid course UUID format.",
        )

    content_uuid: Optional[uuid.UUID] = None
    if payload.content_id and payload.content_id.strip():
        try:
            content_uuid = uuid.UUID(payload.content_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid content UUID format.",
            )

    is_duplicate, score, matched_id, matched_title = content_service.check_duplicate(
        db=db,
        faculty_id=current_faculty.id,
        course_id=course_uuid,
        content_type=payload.content_type,
        title=payload.title,
        content_data=payload.content_data,
        exclude_content_id=content_uuid,
    )

    return DuplicateCheckResponse(
        isDuplicate=is_duplicate,
        similarityScore=score,
        matchedContentId=matched_id,
        matchedTitle=matched_title,
    )


@router.post(
    "/check-question-duplicate",
    response_model=QuestionDuplicateCheckResponse,
    status_code=status.HTTP_200_OK,
    summary="Check Canonical Question for Potential Duplicates",
    description="Deterministically checks whether a canonical question is a duplicate of existing questions owned by authenticated faculty within the specified course.",
)
def check_question_duplicate(
    payload: QuestionDuplicateCheckRequest,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> QuestionDuplicateCheckResponse:
    """
    Checks for duplicates against faculty's existing questions in the specified course.
    Supports self-exclusion when editing questions/content and deterministic ranking.
    """
    try:
        course_uuid = uuid.UUID(payload.course_id.strip())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid course UUID format.",
        )

    content_uuid: Optional[uuid.UUID] = None
    if payload.content_id and payload.content_id.strip():
        try:
            content_uuid = uuid.UUID(payload.content_id.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid content UUID format.",
            )

    return canonical_question_service.check_question_duplicate(
        db=db,
        faculty_id=current_faculty.id,
        course_id=course_uuid,
        question_text=payload.question,
        question_type=payload.question_type,
        options=payload.options,
        exclude_content_id=content_uuid,
        exclude_question_id=payload.question_id,
        threshold=payload.threshold or 0.80,
    )


@router.get(
    "/{content_id}",
    response_model=ContentResponse,
    summary="Get Content Item Details",
    description="Retrieves a single content record owned by the authenticated faculty.",
)
def get_content(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentResponse:
    """
    Retrieves a single content record. Returns 404 if not found or cross-faculty.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Content not found.")

    content = content_service.get_content_by_id(db, current_faculty.id, content_uuid)
    return ContentResponse.from_orm_content(content)


@router.get(
    "/{content_id}/versions",
    response_model=ContentVersionListResponse,
    summary="List Content Versions",
    description="Lists all historical version snapshots for a content item owned by authenticated faculty.",
)
def list_content_versions(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentVersionListResponse:
    """
    Lists historical versions for authenticated owner's content item.
    Returns 404 if content does not exist or belongs to another faculty.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    versions, content = content_service.list_content_versions(
        db=db,
        faculty_id=current_faculty.id,
        content_id=content_uuid,
    )

    return ContentVersionListResponse(
        items=[ContentVersionResponse.from_orm_version(v) for v in versions],
        total=len(versions),
        contentId=str(content.id),
    )


@router.get(
    "/{content_id}/versions/{version_number}",
    response_model=ContentVersionResponse,
    summary="Get Specific Content Version",
    description="Retrieves a specific historical version snapshot for a content item owned by authenticated faculty.",
)
def get_content_version(
    content_id: str = Path(..., description="Content UUID"),
    version_number: int = Path(..., ge=1, description="Version number to retrieve"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentVersionResponse:
    """
    Retrieves a single historical version.
    Returns 404 if content or version is not found, or belongs to another faculty.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    version = content_service.get_content_version(
        db=db,
        faculty_id=current_faculty.id,
        content_id=content_uuid,
        version_number=version_number,
    )

    return ContentVersionResponse.from_orm_version(version)


@router.post(
    "/{content_id}/versions/{version_number}/restore",
    response_model=ContentResponse,
    status_code=status.HTTP_200_OK,
    summary="Restore Historical Content Version",
    description="Restores an existing historical version into the active Content state after creating a snapshot of the current state.",
)
def restore_content_version(
    content_id: str = Path(..., description="Content UUID"),
    version_number: int = Path(..., ge=1, description="Version number to restore"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentResponse:
    """
    Restores a specific historical version into the active content state.
    Enforces faculty ownership, creates a snapshot of the current state, and increments version_number.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    restored_content = content_service.restore_version(
        db=db,
        faculty_id=current_faculty.id,
        content_id=content_uuid,
        version_number=version_number,
    )

    return ContentResponse.from_orm_content(restored_content)


@router.patch(
    "/{content_id}",
    response_model=ContentResponse,
    summary="Update Content Item",
    description="Updates content metadata, status, configuration, or payload.",
)
def update_content(
    payload: ContentUpdate,
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> ContentResponse:
    """
    Updates an existing content record. Returns 404 if not found or cross-faculty.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Content not found.")

    try:
        content = content_service.update_content(db, current_faculty.id, content_uuid, payload)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    return ContentResponse.from_orm_content(content)


@router.delete(
    "/{content_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete Content Item",
    description="Deletes a content record owned by the authenticated faculty.",
)
def delete_content(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
):
    """
    Deletes a content record. Returns 404 if not found or cross-faculty.
    """
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Content not found.")

    content_service.delete_content(db, current_faculty.id, content_uuid)
    return {"success": True, "message": "Content deleted successfully."}


@router.get(
    "/{content_id}/question-paper",
    response_model=QuestionPaperResponse,
    summary="Get Question Paper Representation",
    description="Derives a Question Paper representation from canonical questions with answers strictly excluded.",
)
def get_question_paper(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> QuestionPaperResponse:
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    try:
        return canonical_question_service.get_question_paper(db, current_faculty.id, content_uuid)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))


@router.get(
    "/{content_id}/answer-key",
    response_model=AnswerKeyResponse,
    summary="Get Answer Key Representation",
    description="Derives an Answer Key representation from canonical questions sharing identical questionIds.",
)
def get_answer_key(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> AnswerKeyResponse:
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    try:
        return canonical_question_service.get_answer_key(db, current_faculty.id, content_uuid)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))


@router.get(
    "/{content_id}/sync-validation",
    response_model=QuestionAnswerSyncValidationResult,
    summary="Validate Question-Answer Key Synchronization",
    description="Validates 1:1 parity and ID synchronization between canonical questions and answers.",
)
def validate_content_sync(
    content_id: str = Path(..., description="Content UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> QuestionAnswerSyncValidationResult:
    try:
        content_uuid = uuid.UUID(content_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found.")

    try:
        return canonical_question_service.validate_content_sync(db, current_faculty.id, content_uuid)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
