import logging
import uuid
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Path, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.course import (
    CourseResponse,
    CourseCreateRequest,
    CourseUpdateRequest,
    CourseListResponse,
)
from app.services.course_service import course_service

logger = logging.getLogger("edugen.course_endpoints")

router = APIRouter(prefix="/courses", tags=["Course Management"])


@router.post(
    "",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Course",
    description="Creates a new academic course owned by the authenticated faculty member.",
)
def create_course(
    payload: CourseCreateRequest,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Creates a new course.
    Faculty ownership is strictly derived from the authenticated token.
    """
    course = course_service.create_course(db, current_faculty.id, payload)
    return CourseResponse.from_orm_course(course)


@router.get(
    "",
    response_model=CourseListResponse,
    summary="List Faculty Courses",
    description="Returns a paginated list of courses belonging to the authenticated faculty with search, filter, and sort options.",
)
def list_courses(
    search: Optional[str] = Query(None, description="Search term for code, title, or department"),
    status: Optional[str] = Query(None, description="Filter by status: 'active', 'archived', or 'all'"),
    department: Optional[str] = Query(None, description="Filter by department"),
    semester: Optional[str] = Query(None, description="Filter by semester"),
    sort_by: str = Query("recently_updated", alias="sortBy", description="Sort order"),
    page: int = Query(1, ge=1, description="Page number starting at 1"),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize", description="Items per page"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseListResponse:
    """
    Retrieves the authenticated faculty's courses.
    """
    items, total, active_count, archived_count = course_service.list_courses(
        db=db,
        faculty_id=current_faculty.id,
        search=search,
        status_filter=status,
        department=department,
        semester=semester,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )
    return CourseListResponse(
        items=[CourseResponse.from_orm_course(item) for item in items],
        total=total,
        page=page,
        pageSize=page_size,
        activeCount=active_count,
        archivedCount=archived_count,
    )


@router.get(
    "/{course_id}",
    response_model=CourseResponse,
    summary="Get Course Detail",
    description="Returns detailed information for a specific course owned by the authenticated faculty member.",
)
def get_course(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Retrieves course details. Enforces ownership isolation (returns 404 if not found).
    """
    course = course_service.get_course(db, current_faculty.id, course_id)
    return CourseResponse.from_orm_course(course)


@router.put(
    "/{course_id}",
    response_model=CourseResponse,
    summary="Update Course",
    description="Updates permitted course parameters. Enforces ownership and course code uniqueness.",
)
@router.patch(
    "/{course_id}",
    response_model=CourseResponse,
    include_in_schema=False,
)
def update_course(
    payload: CourseUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Updates an existing course.
    """
    course = course_service.update_course(db, current_faculty.id, course_id, payload)
    return CourseResponse.from_orm_course(course)


@router.patch(
    "/{course_id}/archive",
    response_model=CourseResponse,
    summary="Archive Course",
    description="Archives a course from the active semester schedule without deleting it.",
)
@router.post(
    "/{course_id}/archive",
    response_model=CourseResponse,
    include_in_schema=False,
)
def archive_course(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Archives a course.
    """
    course = course_service.archive_course(db, current_faculty.id, course_id)
    return CourseResponse.from_orm_course(course)


@router.patch(
    "/{course_id}/restore",
    response_model=CourseResponse,
    summary="Restore Course",
    description="Restores an archived course back to active status.",
)
@router.post(
    "/{course_id}/restore",
    response_model=CourseResponse,
    include_in_schema=False,
)
def restore_course(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Restores an archived course.
    """
    course = course_service.restore_course(db, current_faculty.id, course_id)
    return CourseResponse.from_orm_course(course)


@router.post(
    "/{course_id}/duplicate",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Duplicate Course",
    description="Creates a duplicate copy of an existing course for the current faculty with a unique code.",
)
def duplicate_course(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResponse:
    """
    Duplicates a course. Leaves the original course unchanged.
    """
    duplicated = course_service.duplicate_course(db, current_faculty.id, course_id)
    return CourseResponse.from_orm_course(duplicated)


@router.delete(
    "/{course_id}",
    summary="Delete Course",
    description="Deletes a course belonging to the authenticated faculty member.",
)
def delete_course(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Deletes a course.
    """
    course_service.delete_course(db, current_faculty.id, course_id)
    return {"success": True, "message": "Course deleted successfully."}
