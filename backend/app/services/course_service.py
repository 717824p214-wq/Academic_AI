import logging
import uuid
from datetime import datetime, timezone
from typing import Tuple, List, Optional
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import select, func, or_
from fastapi import HTTPException, status

from app.models.course import Course
from app.models.course_unit import CourseUnit
from app.schemas.course import CourseCreateRequest, CourseUpdateRequest

logger = logging.getLogger("edugen.course_service")


class CourseService:
    """
    Manages course curriculum records scoped strictly to authenticated faculty members.
    Enforces ownership isolation and faculty-scoped uniqueness.
    """

    def create_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        payload: CourseCreateRequest,
    ) -> Course:
        """
        Creates a new course owned by the authenticated faculty member.
        Enforces course code uniqueness within the faculty's curriculum.
        """
        normalized_code = payload.course_code.strip().upper()

        # Check uniqueness for this faculty
        dup_stmt = select(Course).where(
            Course.faculty_id == faculty_id,
            Course.course_code == normalized_code,
        )
        existing = db.execute(dup_stmt).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f'Course code "{payload.course_code}" already exists in your curriculum.',
            )

        course = Course(
            faculty_id=faculty_id,
            course_code=normalized_code,
            title=payload.title.strip(),
            department=payload.department.strip(),
            program=payload.program.strip() if payload.program else None,
            semester=str(payload.semester).strip() if payload.semester is not None else None,
            academic_year=payload.academic_year.strip() if payload.academic_year else None,
            credits=payload.credits if payload.credits is not None else 3,
            description=payload.description.strip() if payload.description else None,
            syllabus=payload.syllabus.strip() if payload.syllabus else None,
            status=payload.status.strip().lower() if payload.status else "active",
        )

        db.add(course)
        db.commit()
        db.refresh(course)
        logger.info("Created course %s (%s) for faculty %s", course.id, course.course_code, faculty_id)
        return course

    def list_courses(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        search: Optional[str] = None,
        status_filter: Optional[str] = None,
        department: Optional[str] = None,
        semester: Optional[str] = None,
        sort_by: str = "recently_updated",
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[Course], int, int, int]:
        """
        Retrieves paginated courses strictly scoped to the authenticated faculty.
        Supports search, filtering, and sorting.
        Returns: (items, total_filtered, active_count, archived_count)
        """
        safe_page = max(1, page)
        safe_page_size = min(max(1, page_size), 100)
        offset = (safe_page - 1) * safe_page_size

        # Base query scoped to faculty
        base_stmt = select(Course).where(Course.faculty_id == faculty_id)

        # Search filter
        if search and search.strip():
            term = f"%{search.strip()}%"
            base_stmt = base_stmt.where(
                or_(
                    Course.course_code.ilike(term),
                    Course.title.ilike(term),
                    Course.department.ilike(term),
                )
            )

        # Status filter
        if status_filter and status_filter.strip().lower() != "all":
            base_stmt = base_stmt.where(Course.status == status_filter.strip().lower())

        # Department filter
        if department and department.strip():
            base_stmt = base_stmt.where(Course.department.ilike(f"%{department.strip()}%"))

        # Semester filter
        if semester and str(semester).strip():
            base_stmt = base_stmt.where(Course.semester == str(semester).strip())

        # Total filtered count
        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = db.scalar(count_stmt) or 0

        # Faculty global status counts
        active_count_stmt = select(func.count()).select_from(Course).where(
            Course.faculty_id == faculty_id,
            Course.status == "active",
        )
        active_count = db.scalar(active_count_stmt) or 0

        archived_count_stmt = select(func.count()).select_from(Course).where(
            Course.faculty_id == faculty_id,
            Course.status == "archived",
        )
        archived_count = db.scalar(archived_count_stmt) or 0

        # Sorting
        if sort_by == "name_asc":
            order_clause = Course.title.asc()
        elif sort_by == "name_desc":
            order_clause = Course.title.desc()
        elif sort_by == "code_asc":
            order_clause = Course.course_code.asc()
        elif sort_by == "newest":
            order_clause = Course.created_at.desc()
        elif sort_by == "oldest":
            order_clause = Course.created_at.asc()
        else:  # "recently_updated" default
            order_clause = Course.updated_at.desc()

        query = base_stmt.order_by(order_clause).offset(offset).limit(safe_page_size)
        items = list(db.execute(query).scalars().all())

        return items, total, active_count, archived_count

    def get_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
    ) -> Course:
        """
        Retrieves a course by ID with all curriculum components (units, topics, outcomes, references, resources).
        Enforces strict faculty ownership; returns 404 if not found or owned by another.
        """
        stmt = (
            select(Course)
            .options(
                selectinload(Course.units).selectinload(CourseUnit.topics),
                selectinload(Course.course_outcomes),
                selectinload(Course.references),
                selectinload(Course.resources),
            )
            .where(
                Course.id == course_id,
                Course.faculty_id == faculty_id,
            )
        )
        course = db.execute(stmt).scalar_one_or_none()
        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found.",
            )
        return course

    def update_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        payload: CourseUpdateRequest,
    ) -> Course:
        """
        Updates an existing course.
        Validates duplicate course code if changed.
        """
        course = self.get_course(db, faculty_id, course_id)
        now = datetime.now(timezone.utc)
        update_data = payload.model_dump(exclude_unset=True)

        # Check course_code change
        if "course_code" in update_data and update_data["course_code"]:
            new_code = update_data["course_code"].strip().upper()
            if new_code != course.course_code:
                dup_stmt = select(Course).where(
                    Course.faculty_id == faculty_id,
                    Course.course_code == new_code,
                    Course.id != course_id,
                )
                existing = db.execute(dup_stmt).scalar_one_or_none()
                if existing:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f'Course code "{new_code}" is already in use.',
                    )
                course.course_code = new_code

        if "title" in update_data and update_data["title"]:
            course.title = update_data["title"].strip()
        if "department" in update_data and update_data["department"]:
            course.department = update_data["department"].strip()
        if "program" in update_data:
            course.program = update_data["program"].strip() if update_data["program"] else None
        if "semester" in update_data:
            course.semester = str(update_data["semester"]).strip() if update_data["semester"] is not None else None
        if "academic_year" in update_data:
            course.academic_year = update_data["academic_year"].strip() if update_data["academic_year"] else None
        if "credits" in update_data:
            course.credits = update_data["credits"]
        if "description" in update_data:
            course.description = update_data["description"].strip() if update_data["description"] else None
        if "syllabus" in update_data:
            course.syllabus = update_data["syllabus"].strip() if update_data["syllabus"] else None
        if "status" in update_data and update_data["status"]:
            course.status = update_data["status"].strip().lower()

        course.updated_at = now
        db.commit()
        db.refresh(course)
        logger.info("Updated course %s (%s)", course.id, course.course_code)
        return course

    def archive_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
    ) -> Course:
        """
        Marks a course as archived.
        """
        course = self.get_course(db, faculty_id, course_id)
        now = datetime.now(timezone.utc)
        course.status = "archived"
        course.updated_at = now
        db.commit()
        db.refresh(course)
        logger.info("Archived course %s (%s)", course.id, course.course_code)
        return course

    def restore_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
    ) -> Course:
        """
        Restores an archived course to active status.
        """
        course = self.get_course(db, faculty_id, course_id)
        now = datetime.now(timezone.utc)
        course.status = "active"
        course.updated_at = now
        db.commit()
        db.refresh(course)
        logger.info("Restored course %s (%s)", course.id, course.course_code)
        return course

    def duplicate_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
    ) -> Course:
        """
        Clones an existing course for the current faculty.
        Generates a unique copy code and '(Copy)' title.
        Leaves the original course completely intact.
        """
        original = self.get_course(db, faculty_id, course_id)

        # Generate unique duplicate code
        copy_code = f"{original.course_code}-COPY"
        counter = 1
        while True:
            stmt = select(Course).where(
                Course.faculty_id == faculty_id,
                Course.course_code == copy_code,
            )
            exists = db.execute(stmt).scalar_one_or_none()
            if not exists:
                break
            counter += 1
            copy_code = f"{original.course_code}-COPY{counter}"

        duplicated_course = Course(
            faculty_id=faculty_id,
            course_code=copy_code,
            title=f"{original.title} (Copy)",
            department=original.department,
            program=original.program,
            semester=original.semester,
            academic_year=original.academic_year,
            credits=original.credits,
            description=original.description,
            syllabus=original.syllabus,
            status="active",
        )

        db.add(duplicated_course)
        db.commit()
        db.refresh(duplicated_course)
        logger.info("Duplicated course %s -> new course %s (%s)", original.id, duplicated_course.id, copy_code)
        return duplicated_course

    def delete_course(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
    ) -> bool:
        """
        Deletes a course belonging to the authenticated faculty member.
        """
        course = self.get_course(db, faculty_id, course_id)
        db.delete(course)
        db.commit()
        logger.info("Deleted course %s (%s)", course_id, course.course_code)
        return True


course_service = CourseService()
