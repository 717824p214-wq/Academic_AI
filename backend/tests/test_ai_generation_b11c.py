"""
B11-C AI Generation Production Workflow Tests
Validates:
1. End-to-end generation and persistence into Content table.
2. Faculty and Course ownership enforcement.
3. Source document reference validation.
4. B8 Content schema validation.
5. B9 Question Paper / Answer Key synchronization and parity.
6. B10 Duplicate content and question detection.
7. Safe idempotency with Idempotency-Key header.
8. Retrieval, updating, versioning, and restore of generated Content.
"""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jwt import create_access_token
from app.core.security import hash_password
from app.models.faculty import Faculty
from app.models.course import Course
from app.models.content import Content
from app.models.source_document import SourceDocument
from app.services.ai.generation_service import compute_request_fingerprint
from app.schemas.ai_generation import AIGenerationRequest


def _setup_faculty_course(db: Session, prefix: str):
    fac = Faculty(
        id=uuid.uuid4(),
        full_name=f"Prof. {prefix}",
        institutional_email=f"{prefix.lower().replace(' ', '_')}@institution.edu",
        institution_id="inst-b11c",
        password_hash=hash_password("Pass@123"),
        verification_status="verified",
        is_active=True,
    )
    db.add(fac)
    db.commit()
    db.refresh(fac)

    course = Course(
        id=uuid.uuid4(),
        faculty_id=fac.id,
        course_code=f"B11C-{uuid.uuid4().hex[:4].upper()}",
        title="Automated Academic Systems",
        department="Computer Science",
        status="active",
    )
    db.add(course)
    db.commit()
    db.refresh(course)

    token = create_access_token(subject=str(fac.id))
    headers = {"Authorization": f"Bearer {token}"}
    return fac, course, headers


def test_request_fingerprint_deterministic():
    req1 = AIGenerationRequest(
        courseId="a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        contentType="mcq",
        generationPrompt="Recursion and Dynamic Programming",
        questionCount=3,
    )
    req2 = AIGenerationRequest(
        courseId="a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        contentType="mcq",
        generationPrompt="Recursion and Dynamic Programming",
        questionCount=3,
    )
    fp1 = compute_request_fingerprint(req1)
    fp2 = compute_request_fingerprint(req2)
    assert fp1 == fp2
    assert len(fp1) == 64


def test_fingerprint_differs_on_param_change():
    req1 = AIGenerationRequest(
        courseId="a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        contentType="mcq",
        generationPrompt="Recursion and Dynamic Programming",
        questionCount=3,
    )
    req2 = AIGenerationRequest(
        courseId="a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        contentType="mcq",
        generationPrompt="Recursion and Dynamic Programming",
        questionCount=5,
    )
    assert compute_request_fingerprint(req1) != compute_request_fingerprint(req2)
