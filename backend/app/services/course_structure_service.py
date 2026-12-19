import logging
import uuid
from datetime import datetime, timezone
from typing import List, Set
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from fastapi import HTTPException, status

from app.models.course import Course
from app.models.course_unit import CourseUnit
from app.models.topic import Topic
from app.models.course_outcome import CourseOutcome
from app.models.course_reference import CourseReference
from app.models.course_resource import CourseResource

from app.schemas.course_structure import (
    UnitCreateRequest,
    UnitUpdateRequest,
    TopicCreateRequest,
    TopicUpdateRequest,
    CourseOutcomeCreateRequest,
    CourseOutcomeUpdateRequest,
    CourseReferenceCreateRequest,
    CourseReferenceUpdateRequest,
    CourseResourceCreateRequest,
    CourseResourceUpdateRequest,
)

logger = logging.getLogger("edugen.course_structure_service")


class CourseStructureService:
    """
    Manages course curriculum components: Units, Topics, Course Outcomes,
    Bloom's Taxonomy alignment, References, and Resources.
    Enforces strict ownership: Faculty -> Course -> Child Records.
    """

    # =====================================================================
    # Ownership Verification Helpers
    # =====================================================================

    def _verify_course_ownership(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID
    ) -> Course:
        stmt = select(Course).where(
            Course.id == course_id,
            Course.faculty_id == faculty_id,
        )
        course = db.execute(stmt).scalar_one_or_none()
        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found.",
            )
        return course

    def _verify_unit_ownership(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, unit_id: uuid.UUID
    ) -> CourseUnit:
        # First ensure the course belongs to the faculty
        self._verify_course_ownership(db, faculty_id, course_id)

        # Then ensure the unit belongs to this course
        stmt = select(CourseUnit).where(
            CourseUnit.id == unit_id,
            CourseUnit.course_id == course_id,
        )
        unit = db.execute(stmt).scalar_one_or_none()
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course unit not found.",
            )
        return unit

    # =====================================================================
    # Course Units
    # =====================================================================

    def create_unit(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        payload: UnitCreateRequest,
    ) -> CourseUnit:
        self._verify_course_ownership(db, faculty_id, course_id)

        if payload.unit_number is not None:
            unit_num = payload.unit_number
        else:
            max_num = db.scalar(
                select(func.max(CourseUnit.unit_number)).where(CourseUnit.course_id == course_id)
            )
            unit_num = (max_num or 0) + 1

        unit = CourseUnit(
            course_id=course_id,
            unit_number=unit_num,
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
        )
        db.add(unit)
        db.commit()
        db.refresh(unit)
        logger.info("Created unit %s for course %s", unit.id, course_id)
        return unit

    def list_units(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID
    ) -> List[CourseUnit]:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = (
            select(CourseUnit)
            .where(CourseUnit.course_id == course_id)
            .order_by(CourseUnit.unit_number.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def get_unit(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, unit_id: uuid.UUID
    ) -> CourseUnit:
        return self._verify_unit_ownership(db, faculty_id, course_id, unit_id)

    def update_unit(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        payload: UnitUpdateRequest,
    ) -> CourseUnit:
        unit = self._verify_unit_ownership(db, faculty_id, course_id, unit_id)
        update_data = payload.model_dump(exclude_unset=True)

        if "unit_number" in update_data and update_data["unit_number"] is not None:
            unit.unit_number = update_data["unit_number"]
        if "title" in update_data and update_data["title"]:
            unit.title = update_data["title"].strip()
        if "description" in update_data:
            unit.description = update_data["description"].strip() if update_data["description"] else None

        unit.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(unit)
        return unit

    def delete_unit(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, unit_id: uuid.UUID
    ) -> bool:
        unit = self._verify_unit_ownership(db, faculty_id, course_id, unit_id)
        db.delete(unit)
        db.commit()
        logger.info("Deleted unit %s from course %s", unit_id, course_id)
        return True

    def reorder_units(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, unit_ids: List[str]
    ) -> List[CourseUnit]:
        self._verify_course_ownership(db, faculty_id, course_id)

        existing_units = self.list_units(db, faculty_id, course_id)
        existing_map = {str(u.id): u for u in existing_units}

        # Validate that all submitted IDs belong to this course and no unknown/foreign IDs exist
        submitted_set = set(unit_ids)
        existing_set = set(existing_map.keys())

        if submitted_set != existing_set or len(unit_ids) != len(existing_units):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder payload must contain exactly the full set of unit IDs belonging to this course.",
            )

        now = datetime.now(timezone.utc)
        for index, u_id in enumerate(unit_ids, start=1):
            unit = existing_map[u_id]
            unit.unit_number = index
            unit.updated_at = now

        db.commit()
        return self.list_units(db, faculty_id, course_id)

    # =====================================================================
    # Topics
    # =====================================================================

    def create_topic(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        payload: TopicCreateRequest,
    ) -> Topic:
        self._verify_unit_ownership(db, faculty_id, course_id, unit_id)

        if payload.order_index is not None:
            order_idx = payload.order_index
        else:
            max_idx = db.scalar(
                select(func.max(Topic.order_index)).where(Topic.unit_id == unit_id)
            )
            order_idx = (max_idx or 0) + 1

        topic = Topic(
            unit_id=unit_id,
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            estimated_hours=payload.estimated_hours,
            learning_objectives=payload.learning_objectives or [],
            order_index=order_idx,
        )
        db.add(topic)
        db.commit()
        db.refresh(topic)
        logger.info("Created topic %s for unit %s", topic.id, unit_id)
        return topic

    def list_topics(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, unit_id: uuid.UUID
    ) -> List[Topic]:
        self._verify_unit_ownership(db, faculty_id, course_id, unit_id)
        stmt = (
            select(Topic)
            .where(Topic.unit_id == unit_id)
            .order_by(Topic.order_index.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def get_topic(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        topic_id: uuid.UUID,
    ) -> Topic:
        self._verify_unit_ownership(db, faculty_id, course_id, unit_id)
        stmt = select(Topic).where(
            Topic.id == topic_id,
            Topic.unit_id == unit_id,
        )
        topic = db.execute(stmt).scalar_one_or_none()
        if not topic:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Topic not found.",
            )
        return topic

    def update_topic(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        topic_id: uuid.UUID,
        payload: TopicUpdateRequest,
    ) -> Topic:
        topic = self.get_topic(db, faculty_id, course_id, unit_id, topic_id)
        update_data = payload.model_dump(exclude_unset=True)

        if "title" in update_data and update_data["title"]:
            topic.title = update_data["title"].strip()
        if "description" in update_data:
            topic.description = update_data["description"].strip() if update_data["description"] else None
        if "estimated_hours" in update_data:
            topic.estimated_hours = update_data["estimated_hours"]
        if "learning_objectives" in update_data:
            topic.learning_objectives = update_data["learning_objectives"] or []
        if "order_index" in update_data and update_data["order_index"] is not None:
            topic.order_index = update_data["order_index"]

        topic.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(topic)
        return topic

    def delete_topic(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        topic_id: uuid.UUID,
    ) -> bool:
        topic = self.get_topic(db, faculty_id, course_id, unit_id, topic_id)
        db.delete(topic)
        db.commit()
        logger.info("Deleted topic %s from unit %s", topic_id, unit_id)
        return True

    def reorder_topics(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        unit_id: uuid.UUID,
        topic_ids: List[str],
    ) -> List[Topic]:
        self._verify_unit_ownership(db, faculty_id, course_id, unit_id)

        existing_topics = self.list_topics(db, faculty_id, course_id, unit_id)
        existing_map = {str(t.id): t for t in existing_topics}

        submitted_set = set(topic_ids)
        existing_set = set(existing_map.keys())

        if submitted_set != existing_set or len(topic_ids) != len(existing_topics):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder payload must contain exactly the full set of topic IDs belonging to this unit.",
            )

        now = datetime.now(timezone.utc)
        for index, t_id in enumerate(topic_ids, start=1):
            topic = existing_map[t_id]
            topic.order_index = index
            topic.updated_at = now

        db.commit()
        return self.list_topics(db, faculty_id, course_id, unit_id)

    # =====================================================================
    # Course Outcomes (Bloom's Taxonomy Aligned)
    # =====================================================================

    def create_outcome(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        payload: CourseOutcomeCreateRequest,
    ) -> CourseOutcome:
        self._verify_course_ownership(db, faculty_id, course_id)

        if payload.order_index is not None:
            order_idx = payload.order_index
        else:
            max_idx = db.scalar(
                select(func.max(CourseOutcome.order_index)).where(CourseOutcome.course_id == course_id)
            )
            order_idx = (max_idx or 0) + 1

        code = payload.code.strip() if payload.code else f"CO{order_idx}"

        outcome = CourseOutcome(
            course_id=course_id,
            code=code,
            description=payload.description.strip(),
            bloom_level=payload.bloom_level or "Understand",
            order_index=order_idx,
        )
        db.add(outcome)
        db.commit()
        db.refresh(outcome)
        logger.info("Created course outcome %s (%s) for course %s", outcome.id, outcome.code, course_id)
        return outcome

    def list_outcomes(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID
    ) -> List[CourseOutcome]:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = (
            select(CourseOutcome)
            .where(CourseOutcome.course_id == course_id)
            .order_by(CourseOutcome.order_index.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def get_outcome(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, outcome_id: uuid.UUID
    ) -> CourseOutcome:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = select(CourseOutcome).where(
            CourseOutcome.id == outcome_id,
            CourseOutcome.course_id == course_id,
        )
        outcome = db.execute(stmt).scalar_one_or_none()
        if not outcome:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course outcome not found.",
            )
        return outcome

    def update_outcome(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        outcome_id: uuid.UUID,
        payload: CourseOutcomeUpdateRequest,
    ) -> CourseOutcome:
        outcome = self.get_outcome(db, faculty_id, course_id, outcome_id)
        update_data = payload.model_dump(exclude_unset=True)

        if "code" in update_data and update_data["code"]:
            outcome.code = update_data["code"].strip()
        if "description" in update_data and update_data["description"]:
            outcome.description = update_data["description"].strip()
        if "bloom_level" in update_data and update_data["bloom_level"]:
            outcome.bloom_level = update_data["bloom_level"]
        if "order_index" in update_data and update_data["order_index"] is not None:
            outcome.order_index = update_data["order_index"]

        outcome.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(outcome)
        return outcome

    def delete_outcome(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, outcome_id: uuid.UUID
    ) -> bool:
        outcome = self.get_outcome(db, faculty_id, course_id, outcome_id)
        db.delete(outcome)
        db.commit()
        logger.info("Deleted outcome %s from course %s", outcome_id, course_id)
        return True

    def reorder_outcomes(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, outcome_ids: List[str]
    ) -> List[CourseOutcome]:
        self._verify_course_ownership(db, faculty_id, course_id)

        existing_outcomes = self.list_outcomes(db, faculty_id, course_id)
        existing_map = {str(o.id): o for o in existing_outcomes}

        submitted_set = set(outcome_ids)
        existing_set = set(existing_map.keys())

        if submitted_set != existing_set or len(outcome_ids) != len(existing_outcomes):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder payload must contain exactly the full set of outcome IDs belonging to this course.",
            )

        now = datetime.now(timezone.utc)
        for index, o_id in enumerate(outcome_ids, start=1):
            outcome = existing_map[o_id]
            outcome.order_index = index
            outcome.updated_at = now

        db.commit()
        return self.list_outcomes(db, faculty_id, course_id)

    # =====================================================================
    # Course References
    # =====================================================================

    def create_reference(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        payload: CourseReferenceCreateRequest,
    ) -> CourseReference:
        self._verify_course_ownership(db, faculty_id, course_id)

        if payload.order_index is not None:
            order_idx = payload.order_index
        else:
            max_idx = db.scalar(
                select(func.max(CourseReference.order_index)).where(CourseReference.course_id == course_id)
            )
            order_idx = (max_idx or 0) + 1

        ref = CourseReference(
            course_id=course_id,
            title=payload.title.strip(),
            author=payload.author.strip() if payload.author else None,
            type=payload.type or "book",
            url=payload.url.strip() if payload.url else None,
            description=payload.description.strip() if payload.description else None,
            publisher=payload.publisher.strip() if payload.publisher else None,
            year=payload.year,
            edition=payload.edition.strip() if payload.edition else None,
            isbn=payload.isbn.strip() if payload.isbn else None,
            order_index=order_idx,
        )
        db.add(ref)
        db.commit()
        db.refresh(ref)
        logger.info("Created reference %s for course %s", ref.id, course_id)
        return ref

    def list_references(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID
    ) -> List[CourseReference]:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = (
            select(CourseReference)
            .where(CourseReference.course_id == course_id)
            .order_by(CourseReference.order_index.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def get_reference(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, reference_id: uuid.UUID
    ) -> CourseReference:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = select(CourseReference).where(
            CourseReference.id == reference_id,
            CourseReference.course_id == course_id,
        )
        ref = db.execute(stmt).scalar_one_or_none()
        if not ref:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course reference not found.",
            )
        return ref

    def update_reference(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        reference_id: uuid.UUID,
        payload: CourseReferenceUpdateRequest,
    ) -> CourseReference:
        ref = self.get_reference(db, faculty_id, course_id, reference_id)
        update_data = payload.model_dump(exclude_unset=True)

        if "title" in update_data and update_data["title"]:
            ref.title = update_data["title"].strip()
        if "author" in update_data:
            ref.author = update_data["author"].strip() if update_data["author"] else None
        if "type" in update_data and update_data["type"]:
            ref.type = update_data["type"]
        if "url" in update_data:
            ref.url = update_data["url"].strip() if update_data["url"] else None
        if "description" in update_data:
            ref.description = update_data["description"].strip() if update_data["description"] else None
        if "publisher" in update_data:
            ref.publisher = update_data["publisher"].strip() if update_data["publisher"] else None
        if "year" in update_data:
            ref.year = update_data["year"]
        if "edition" in update_data:
            ref.edition = update_data["edition"].strip() if update_data["edition"] else None
        if "isbn" in update_data:
            ref.isbn = update_data["isbn"].strip() if update_data["isbn"] else None
        if "order_index" in update_data and update_data["order_index"] is not None:
            ref.order_index = update_data["order_index"]

        ref.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(ref)
        return ref

    def delete_reference(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, reference_id: uuid.UUID
    ) -> bool:
        ref = self.get_reference(db, faculty_id, course_id, reference_id)
        db.delete(ref)
        db.commit()
        logger.info("Deleted reference %s from course %s", reference_id, course_id)
        return True

    def reorder_references(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, reference_ids: List[str]
    ) -> List[CourseReference]:
        self._verify_course_ownership(db, faculty_id, course_id)

        existing = self.list_references(db, faculty_id, course_id)
        existing_map = {str(r.id): r for r in existing}

        submitted_set = set(reference_ids)
        existing_set = set(existing_map.keys())

        if submitted_set != existing_set or len(reference_ids) != len(existing):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder payload must contain exactly the full set of reference IDs belonging to this course.",
            )

        now = datetime.now(timezone.utc)
        for index, r_id in enumerate(reference_ids, start=1):
            ref = existing_map[r_id]
            ref.order_index = index
            ref.updated_at = now

        db.commit()
        return self.list_references(db, faculty_id, course_id)

    # =====================================================================
    # Course Resources
    # =====================================================================

    def create_resource(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        payload: CourseResourceCreateRequest,
    ) -> CourseResource:
        self._verify_course_ownership(db, faculty_id, course_id)

        if payload.order_index is not None:
            order_idx = payload.order_index
        else:
            max_idx = db.scalar(
                select(func.max(CourseResource.order_index)).where(CourseResource.course_id == course_id)
            )
            order_idx = (max_idx or 0) + 1

        resource = CourseResource(
            course_id=course_id,
            title=payload.title.strip(),
            type=payload.type or "document",
            url=payload.url.strip() if payload.url else None,
            description=payload.description.strip() if payload.description else None,
            order_index=order_idx,
        )
        db.add(resource)
        db.commit()
        db.refresh(resource)
        logger.info("Created resource %s for course %s", resource.id, course_id)
        return resource

    def list_resources(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID
    ) -> List[CourseResource]:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = (
            select(CourseResource)
            .where(CourseResource.course_id == course_id)
            .order_by(CourseResource.order_index.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def get_resource(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, resource_id: uuid.UUID
    ) -> CourseResource:
        self._verify_course_ownership(db, faculty_id, course_id)
        stmt = select(CourseResource).where(
            CourseResource.id == resource_id,
            CourseResource.course_id == course_id,
        )
        resource = db.execute(stmt).scalar_one_or_none()
        if not resource:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course resource not found.",
            )
        return resource

    def update_resource(
        self,
        db: Session,
        faculty_id: uuid.UUID,
        course_id: uuid.UUID,
        resource_id: uuid.UUID,
        payload: CourseResourceUpdateRequest,
    ) -> CourseResource:
        resource = self.get_resource(db, faculty_id, course_id, resource_id)
        update_data = payload.model_dump(exclude_unset=True)

        if "title" in update_data and update_data["title"]:
            resource.title = update_data["title"].strip()
        if "type" in update_data and update_data["type"]:
            resource.type = update_data["type"]
        if "url" in update_data:
            resource.url = update_data["url"].strip() if update_data["url"] else None
        if "description" in update_data:
            resource.description = update_data["description"].strip() if update_data["description"] else None
        if "order_index" in update_data and update_data["order_index"] is not None:
            resource.order_index = update_data["order_index"]

        resource.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(resource)
        return resource

    def delete_resource(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, resource_id: uuid.UUID
    ) -> bool:
        resource = self.get_resource(db, faculty_id, course_id, resource_id)
        db.delete(resource)
        db.commit()
        logger.info("Deleted resource %s from course %s", resource_id, course_id)
        return True

    def reorder_resources(
        self, db: Session, faculty_id: uuid.UUID, course_id: uuid.UUID, resource_ids: List[str]
    ) -> List[CourseResource]:
        self._verify_course_ownership(db, faculty_id, course_id)

        existing = self.list_resources(db, faculty_id, course_id)
        existing_map = {str(r.id): r for r in existing}

        submitted_set = set(resource_ids)
        existing_set = set(existing_map.keys())

        if submitted_set != existing_set or len(resource_ids) != len(existing):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder payload must contain exactly the full set of resource IDs belonging to this course.",
            )

        now = datetime.now(timezone.utc)
        for index, r_id in enumerate(resource_ids, start=1):
            resource = existing_map[r_id]
            resource.order_index = index
            resource.updated_at = now

        db.commit()
        return self.list_resources(db, faculty_id, course_id)


course_structure_service = CourseStructureService()
