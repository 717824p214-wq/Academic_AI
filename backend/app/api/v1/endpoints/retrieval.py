import logging
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_active_faculty
from app.models.faculty import Faculty
from app.schemas.retrieval import (
    RetrievalSearchRequest,
    RetrievalSearchResponse,
)
from app.services.retrieval_service import retrieval_service

logger = logging.getLogger("edugen.retrieval_endpoints")

router = APIRouter(prefix="/retrieval", tags=["Semantic Vector Retrieval (Module B12-D)"])


@router.post(
    "/search",
    response_model=RetrievalSearchResponse,
    status_code=status.HTTP_200_OK,
    summary="Semantic Vector Retrieval over Document Chunks",
    description="Performs semantic vector retrieval against faculty-owned document chunks using pgvector cosine distance.",
)
def search_chunks(
    request: RetrievalSearchRequest,
    provider: Optional[str] = Query(None, description="Optional provider override ('mock' or 'gemini')"),
    current_faculty: Faculty = Depends(get_current_active_faculty),
    db: Session = Depends(get_db),
) -> RetrievalSearchResponse:
    """
    Protected semantic vector retrieval endpoint (Module B12-D):
    - Authenticates faculty member (returns 401 Unauthorized for unauthenticated requests).
    - Scopes vector search strictly to chunks owned by authenticated faculty.
    - Validates optional course and document filters (returns 404 for invalid/unowned scopes).
    - Generates query embedding using configured embedding provider (Mock or Gemini).
    - Uses PostgreSQL pgvector cosine distance operator `<=>` with deterministic tie-breaking.
    - Applies top_k (1 to 50) and optional similarity threshold [0.0, 1.0].
    - Returns safe chunk metadata and similarity scores without exposing raw vector float arrays or internal storage paths.
    - Never mutates the database (strictly READ-ONLY).
    """
    return retrieval_service.search_chunks(
        db=db,
        faculty_id=current_faculty.id,
        request=request,
        provider_name=provider,
    )
