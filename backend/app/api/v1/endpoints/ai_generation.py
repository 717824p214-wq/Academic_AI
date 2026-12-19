from typing import Optional
from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_active_faculty
from app.dependencies.database import get_db
from app.models.faculty import Faculty
from app.schemas.ai_generation import (
    AIGenerationRequest,
    AIGenerationResponse,
)
from app.services.ai.generation_service import ai_generation_service

router = APIRouter(prefix="/ai", tags=["AI Generation"])


@router.post(
    "/generate",
    response_model=AIGenerationResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate Academic Content via AI Provider",
    description="Provider-independent academic content generation supporting MCQ, Assessment, Activity, and Learning Material. Validates ownership, enforces B8/B9 contracts, detects B10 duplicates, and persists to Content library with idempotency.",
)
def generate_academic_content(
    payload: AIGenerationRequest,
    idempotency_key: Optional[str] = Header(
        None,
        alias="Idempotency-Key",
        description="Optional client idempotency key for safe retries",
    ),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> AIGenerationResponse:
    """
    Protected AI generation endpoint:
    - Verifies active faculty authentication
    - Enforces course ownership (404 on cross-faculty course access)
    - Validates source documents if referenced
    - Checks safe idempotency retry
    - Invokes provider abstraction
    - Validates output structure against B8/B9 content contracts
    - Synchronizes canonical questions and answer keys
    - Detects content-level and question-level duplicates
    - Persists generated Content atomically
    - Returns normalized generation response
    """
    return ai_generation_service.generate_content(
        db=db,
        faculty_id=current_faculty.id,
        request=payload,
        idempotency_key=idempotency_key,
    )
