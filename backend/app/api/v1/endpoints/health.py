import logging
from typing import Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.core.config import settings
from app.dependencies.database import get_db
from app.schemas.health import HealthResponse, DatabaseHealthResponse

logger = logging.getLogger("edugen.health")

router = APIRouter(prefix="/health", tags=["System & Health"])


@router.get(
    "",
    response_model=HealthResponse,
    summary="API Health Status",
    description="Returns the operational status of the EduGen Faculty backend service.",
)
def check_health() -> Dict[str, Any]:
    """
    Public health check endpoint.
    Used by load balancers, monitoring probes, and frontend status checks.
    """
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.VERSION,
        "environment": settings.APP_ENV,
    }


@router.get(
    "/db",
    response_model=DatabaseHealthResponse,
    summary="Database Connectivity Health Check",
    description="Tests live connectivity to the PostgreSQL application database.",
    responses={
        200: {
            "description": "Database connected successfully",
            "content": {
                "application/json": {
                    "example": {
                        "status": "ok",
                        "database": "connected",
                        "dialect": "postgresql"
                    }
                }
            },
        },
        503: {
            "description": "Database connection failed",
            "content": {
                "application/json": {
                    "example": {
                        "detail": {
                            "status": "error",
                            "database": "disconnected",
                            "message": "Database connectivity check failed"
                        }
                    }
                }
            },
        },
    },
)
def check_database_health(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Verifies that SQLAlchemy can connect and execute a ping query on the database.
    Catches connection failures and returns HTTP 503 without exposing credentials or internal traces.
    """
    try:
        # Execute basic ping query
        result = db.execute(text("SELECT 1")).scalar()
        if result == 1:
            dialect_name = db.bind.dialect.name if db.bind else "postgresql"
            return {
                "status": "ok",
                "database": "connected",
                "dialect": dialect_name,
            }
        raise Exception("Database returned unexpected response")
    except Exception as exc:
        logger.error("Database health check failed: %s", str(exc), exc_info=False)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "error",
                "database": "disconnected",
                "message": "Database connectivity check failed. Please ensure PostgreSQL is running.",
            },
        )
