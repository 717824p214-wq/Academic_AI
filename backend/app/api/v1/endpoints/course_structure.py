import uuid
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.course_structure import (
    UnitCreateRequest,
    UnitUpdateRequest,
    UnitResponse,
    UnitReorderRequest,
    TopicCreateRequest,
    TopicUpdateRequest,
    TopicResponse,
    TopicReorderRequest,
    CourseOutcomeCreateRequest,
    CourseOutcomeUpdateRequest,
    CourseOutcomeResponse,
    OutcomeReorderRequest,
    CourseReferenceCreateRequest,
    CourseReferenceUpdateRequest,
    CourseReferenceResponse,
    ReferenceReorderRequest,
    CourseResourceCreateRequest,
    CourseResourceUpdateRequest,
    CourseResourceResponse,
    ResourceReorderRequest,
)
from app.services.course_structure_service import course_structure_service

router = APIRouter(prefix="/courses/{course_id}", tags=["Course Structure"])


# =====================================================================
# Units
# =====================================================================

@router.post(
    "/units",
    response_model=UnitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Course Unit",
)
def create_unit(
    payload: UnitCreateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> UnitResponse:
    unit = course_structure_service.create_unit(db, current_faculty.id, course_id, payload)
    return UnitResponse.from_orm_unit(unit)


@router.get(
    "/units",
    response_model=List[UnitResponse],
    summary="List Course Units",
)
def list_units(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[UnitResponse]:
    units = course_structure_service.list_units(db, current_faculty.id, course_id)
    return [UnitResponse.from_orm_unit(u) for u in units]


@router.post(
    "/units/reorder",
    response_model=List[UnitResponse],
    summary="Reorder Course Units",
)
@router.patch(
    "/units/reorder",
    response_model=List[UnitResponse],
    include_in_schema=False,
)
def reorder_units(
    payload: UnitReorderRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[UnitResponse]:
    units = course_structure_service.reorder_units(db, current_faculty.id, course_id, payload.unit_ids)
    return [UnitResponse.from_orm_unit(u) for u in units]


@router.get(
    "/units/{unit_id}",
    response_model=UnitResponse,
    summary="Get Course Unit",
)
def get_unit(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> UnitResponse:
    unit = course_structure_service.get_unit(db, current_faculty.id, course_id, unit_id)
    return UnitResponse.from_orm_unit(unit)


@router.put(
    "/units/{unit_id}",
    response_model=UnitResponse,
    summary="Update Course Unit",
)
@router.patch(
    "/units/{unit_id}",
    response_model=UnitResponse,
    include_in_schema=False,
)
def update_unit(
    payload: UnitUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> UnitResponse:
    unit = course_structure_service.update_unit(db, current_faculty.id, course_id, unit_id, payload)
    return UnitResponse.from_orm_unit(unit)


@router.delete(
    "/units/{unit_id}",
    summary="Delete Course Unit",
)
def delete_unit(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    course_structure_service.delete_unit(db, current_faculty.id, course_id, unit_id)
    return {"success": True, "message": "Unit deleted successfully."}


# =====================================================================
# Topics
# =====================================================================

@router.post(
    "/units/{unit_id}/topics",
    response_model=TopicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Topic",
)
def create_topic(
    payload: TopicCreateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> TopicResponse:
    topic = course_structure_service.create_topic(db, current_faculty.id, course_id, unit_id, payload)
    return TopicResponse.from_orm_topic(topic)


@router.get(
    "/units/{unit_id}/topics",
    response_model=List[TopicResponse],
    summary="List Topics in Unit",
)
def list_topics(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[TopicResponse]:
    topics = course_structure_service.list_topics(db, current_faculty.id, course_id, unit_id)
    return [TopicResponse.from_orm_topic(t) for t in topics]


@router.post(
    "/units/{unit_id}/topics/reorder",
    response_model=List[TopicResponse],
    summary="Reorder Topics in Unit",
)
@router.patch(
    "/units/{unit_id}/topics/reorder",
    response_model=List[TopicResponse],
    include_in_schema=False,
)
def reorder_topics(
    payload: TopicReorderRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[TopicResponse]:
    topics = course_structure_service.reorder_topics(db, current_faculty.id, course_id, unit_id, payload.topic_ids)
    return [TopicResponse.from_orm_topic(t) for t in topics]


@router.get(
    "/units/{unit_id}/topics/{topic_id}",
    response_model=TopicResponse,
    summary="Get Topic",
)
def get_topic(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    topic_id: uuid.UUID = Path(..., description="Topic UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> TopicResponse:
    topic = course_structure_service.get_topic(db, current_faculty.id, course_id, unit_id, topic_id)
    return TopicResponse.from_orm_topic(topic)


@router.put(
    "/units/{unit_id}/topics/{topic_id}",
    response_model=TopicResponse,
    summary="Update Topic",
)
@router.patch(
    "/units/{unit_id}/topics/{topic_id}",
    response_model=TopicResponse,
    include_in_schema=False,
)
def update_topic(
    payload: TopicUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    topic_id: uuid.UUID = Path(..., description="Topic UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> TopicResponse:
    topic = course_structure_service.update_topic(db, current_faculty.id, course_id, unit_id, topic_id, payload)
    return TopicResponse.from_orm_topic(topic)


@router.delete(
    "/units/{unit_id}/topics/{topic_id}",
    summary="Delete Topic",
)
def delete_topic(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    unit_id: uuid.UUID = Path(..., description="Unit UUID"),
    topic_id: uuid.UUID = Path(..., description="Topic UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    course_structure_service.delete_topic(db, current_faculty.id, course_id, unit_id, topic_id)
    return {"success": True, "message": "Topic deleted successfully."}


# =====================================================================
# Course Outcomes
# =====================================================================

@router.post(
    "/outcomes",
    response_model=CourseOutcomeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Course Outcome",
)
def create_outcome(
    payload: CourseOutcomeCreateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseOutcomeResponse:
    outcome = course_structure_service.create_outcome(db, current_faculty.id, course_id, payload)
    return CourseOutcomeResponse.from_orm_outcome(outcome)


@router.get(
    "/outcomes",
    response_model=List[CourseOutcomeResponse],
    summary="List Course Outcomes",
)
def list_outcomes(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseOutcomeResponse]:
    outcomes = course_structure_service.list_outcomes(db, current_faculty.id, course_id)
    return [CourseOutcomeResponse.from_orm_outcome(o) for o in outcomes]


@router.post(
    "/outcomes/reorder",
    response_model=List[CourseOutcomeResponse],
    summary="Reorder Course Outcomes",
)
@router.patch(
    "/outcomes/reorder",
    response_model=List[CourseOutcomeResponse],
    include_in_schema=False,
)
def reorder_outcomes(
    payload: OutcomeReorderRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseOutcomeResponse]:
    outcomes = course_structure_service.reorder_outcomes(db, current_faculty.id, course_id, payload.outcome_ids)
    return [CourseOutcomeResponse.from_orm_outcome(o) for o in outcomes]


@router.get(
    "/outcomes/{outcome_id}",
    response_model=CourseOutcomeResponse,
    summary="Get Course Outcome",
)
def get_outcome(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    outcome_id: uuid.UUID = Path(..., description="Outcome UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseOutcomeResponse:
    outcome = course_structure_service.get_outcome(db, current_faculty.id, course_id, outcome_id)
    return CourseOutcomeResponse.from_orm_outcome(outcome)


@router.put(
    "/outcomes/{outcome_id}",
    response_model=CourseOutcomeResponse,
    summary="Update Course Outcome",
)
@router.patch(
    "/outcomes/{outcome_id}",
    response_model=CourseOutcomeResponse,
    include_in_schema=False,
)
def update_outcome(
    payload: CourseOutcomeUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    outcome_id: uuid.UUID = Path(..., description="Outcome UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseOutcomeResponse:
    outcome = course_structure_service.update_outcome(db, current_faculty.id, course_id, outcome_id, payload)
    return CourseOutcomeResponse.from_orm_outcome(outcome)


@router.delete(
    "/outcomes/{outcome_id}",
    summary="Delete Course Outcome",
)
def delete_outcome(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    outcome_id: uuid.UUID = Path(..., description="Outcome UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    course_structure_service.delete_outcome(db, current_faculty.id, course_id, outcome_id)
    return {"success": True, "message": "Course outcome deleted successfully."}


# =====================================================================
# References
# =====================================================================

@router.post(
    "/references",
    response_model=CourseReferenceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Course Reference",
)
def create_reference(
    payload: CourseReferenceCreateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseReferenceResponse:
    ref = course_structure_service.create_reference(db, current_faculty.id, course_id, payload)
    return CourseReferenceResponse.from_orm_reference(ref)


@router.get(
    "/references",
    response_model=List[CourseReferenceResponse],
    summary="List Course References",
)
def list_references(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseReferenceResponse]:
    refs = course_structure_service.list_references(db, current_faculty.id, course_id)
    return [CourseReferenceResponse.from_orm_reference(r) for r in refs]


@router.post(
    "/references/reorder",
    response_model=List[CourseReferenceResponse],
    summary="Reorder Course References",
)
@router.patch(
    "/references/reorder",
    response_model=List[CourseReferenceResponse],
    include_in_schema=False,
)
def reorder_references(
    payload: ReferenceReorderRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseReferenceResponse]:
    refs = course_structure_service.reorder_references(db, current_faculty.id, course_id, payload.reference_ids)
    return [CourseReferenceResponse.from_orm_reference(r) for r in refs]


@router.get(
    "/references/{reference_id}",
    response_model=CourseReferenceResponse,
    summary="Get Course Reference",
)
def get_reference(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    reference_id: uuid.UUID = Path(..., description="Reference UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseReferenceResponse:
    ref = course_structure_service.get_reference(db, current_faculty.id, course_id, reference_id)
    return CourseReferenceResponse.from_orm_reference(ref)


@router.put(
    "/references/{reference_id}",
    response_model=CourseReferenceResponse,
    summary="Update Course Reference",
)
@router.patch(
    "/references/{reference_id}",
    response_model=CourseReferenceResponse,
    include_in_schema=False,
)
def update_reference(
    payload: CourseReferenceUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    reference_id: uuid.UUID = Path(..., description="Reference UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseReferenceResponse:
    ref = course_structure_service.update_reference(db, current_faculty.id, course_id, reference_id, payload)
    return CourseReferenceResponse.from_orm_reference(ref)


@router.delete(
    "/references/{reference_id}",
    summary="Delete Course Reference",
)
def delete_reference(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    reference_id: uuid.UUID = Path(..., description="Reference UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    course_structure_service.delete_reference(db, current_faculty.id, course_id, reference_id)
    return {"success": True, "message": "Reference deleted successfully."}


# =====================================================================
# Resources
# =====================================================================

@router.post(
    "/resources",
    response_model=CourseResourceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Course Resource",
)
def create_resource(
    payload: CourseResourceCreateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResourceResponse:
    res = course_structure_service.create_resource(db, current_faculty.id, course_id, payload)
    return CourseResourceResponse.from_orm_resource(res)


@router.get(
    "/resources",
    response_model=List[CourseResourceResponse],
    summary="List Course Resources",
)
def list_resources(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseResourceResponse]:
    resources = course_structure_service.list_resources(db, current_faculty.id, course_id)
    return [CourseResourceResponse.from_orm_resource(r) for r in resources]


@router.post(
    "/resources/reorder",
    response_model=List[CourseResourceResponse],
    summary="Reorder Course Resources",
)
@router.patch(
    "/resources/reorder",
    response_model=List[CourseResourceResponse],
    include_in_schema=False,
)
def reorder_resources(
    payload: ResourceReorderRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> List[CourseResourceResponse]:
    resources = course_structure_service.reorder_resources(db, current_faculty.id, course_id, payload.resource_ids)
    return [CourseResourceResponse.from_orm_resource(r) for r in resources]


@router.get(
    "/resources/{resource_id}",
    response_model=CourseResourceResponse,
    summary="Get Course Resource",
)
def get_resource(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    resource_id: uuid.UUID = Path(..., description="Resource UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResourceResponse:
    res = course_structure_service.get_resource(db, current_faculty.id, course_id, resource_id)
    return CourseResourceResponse.from_orm_resource(res)


@router.put(
    "/resources/{resource_id}",
    response_model=CourseResourceResponse,
    summary="Update Course Resource",
)
@router.patch(
    "/resources/{resource_id}",
    response_model=CourseResourceResponse,
    include_in_schema=False,
)
def update_resource(
    payload: CourseResourceUpdateRequest,
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    resource_id: uuid.UUID = Path(..., description="Resource UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> CourseResourceResponse:
    res = course_structure_service.update_resource(db, current_faculty.id, course_id, resource_id, payload)
    return CourseResourceResponse.from_orm_resource(res)


@router.delete(
    "/resources/{resource_id}",
    summary="Delete Course Resource",
)
def delete_resource(
    course_id: uuid.UUID = Path(..., description="Course UUID"),
    resource_id: uuid.UUID = Path(..., description="Resource UUID"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    course_structure_service.delete_resource(db, current_faculty.id, course_id, resource_id)
    return {"success": True, "message": "Resource deleted successfully."}
