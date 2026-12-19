import logging
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.faculty import (
    FacultyResponse,
    FacultyProfileUpdateRequest,
    FacultySettingsResponse,
    FacultySettingsUpdateRequest,
)
from app.services.faculty_service import faculty_service

logger = logging.getLogger("edugen.faculty_endpoints")

router = APIRouter(prefix="/faculty", tags=["Faculty Profile & Settings"])


@router.get(
    "/profile",
    response_model=FacultyResponse,
    summary="Get Current Faculty Profile",
    description="Returns profile information for the authenticated faculty member.",
)
def get_profile(
    current_faculty: Faculty = Depends(get_current_active_faculty),
) -> FacultyResponse:
    """
    Retrieves safe faculty profile information.
    Never exposes passwords, hashes, or security secrets.
    """
    return FacultyResponse.from_orm_faculty(current_faculty)


@router.put(
    "/profile",
    response_model=FacultyResponse,
    summary="Update Faculty Profile",
    description="Updates permitted profile fields (name, contact email, phone, department, designation, avatar).",
)
@router.patch(
    "/profile",
    response_model=FacultyResponse,
    include_in_schema=False,
)
def update_profile(
    payload: FacultyProfileUpdateRequest,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> FacultyResponse:
    """
    Updates profile fields for the authenticated faculty member.
    Institutional email and accreditation identity are immutable.
    """
    updated_faculty = faculty_service.update_profile(db, current_faculty, payload)
    return FacultyResponse.from_orm_faculty(updated_faculty)


@router.get(
    "/settings",
    response_model=FacultySettingsResponse,
    summary="Get Faculty Workspace Settings",
    description="Retrieves persistent preferences for theme, notifications, and academic generation defaults.",
)
def get_settings(
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> FacultySettingsResponse:
    """
    Returns user settings or provisions defaults if accessing for the first time.
    """
    settings = faculty_service.get_or_create_settings(db, current_faculty.id)
    return FacultySettingsResponse.from_orm_settings(settings)


@router.put(
    "/settings",
    response_model=FacultySettingsResponse,
    summary="Update Faculty Workspace Settings",
    description="Updates theme, notification preferences, or academic generation defaults.",
)
@router.patch(
    "/settings",
    response_model=FacultySettingsResponse,
    include_in_schema=False,
)
def update_settings(
    payload: FacultySettingsUpdateRequest,
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> FacultySettingsResponse:
    """
    Updates settings for the authenticated faculty member.
    Strictly isolated to current faculty account.
    """
    settings = faculty_service.update_settings(db, current_faculty.id, payload)
    return FacultySettingsResponse.from_orm_settings(settings)
