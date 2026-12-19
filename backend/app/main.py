import logging
import sys
from contextlib import asynccontextmanager
from typing import Dict, Any

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.api.router import api_router

# Configure centralized structured logging
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)

logger = logging.getLogger("edugen.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application startup and shutdown lifecycle management.
    """
    logger.info("Initializing %s v%s in %s mode", settings.APP_NAME, settings.VERSION, settings.APP_ENV)
    logger.info("Configured CORS Allowed Origins: %s", settings.CORS_ORIGINS)
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


# Initialize FastAPI Application
app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "Production-ready backend API for EduGen Faculty: "
        "AI-Powered Academic Content, Assessment, and Question Generation System."
    ),
    version=settings.VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Configure Cross-Origin Resource Sharing (CORS)
# Supports configured frontend dev server (e.g., http://localhost:5173, http://localhost:3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
)


# =====================================================================
# Centralized Error Handlers (Consistent JSON, No Leaked Secrets)
# =====================================================================

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """
    Transforms Pydantic validation errors into consistent, frontend-friendly JSON.
    """
    formatted_errors: Dict[str, list] = {}
    for err in exc.errors():
        field_loc = ".".join(str(loc) for loc in err["loc"] if loc != "body") or "payload"
        if field_loc not in formatted_errors:
            formatted_errors[field_loc] = []
        formatted_errors[field_loc].append(err["msg"])

    logger.warning("Validation failed for %s %s: %s", request.method, request.url.path, formatted_errors)
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "success": False,
            "message": "Validation error in request payload or query parameters.",
            "errors": formatted_errors,
            "statusCode": 422,
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """
    Handles standard HTTP exceptions with consistent JSON formatting.
    """
    detail = exc.detail
    message = detail if isinstance(detail, str) else detail.get("message", "An HTTP error occurred") if isinstance(detail, dict) else str(detail)
    
    return JSONResponse(
        status_code=exc.status_code,
        headers=exc.headers,
        content={
            "success": False,
            "message": message,
            "detail": detail if isinstance(detail, dict) else None,
            "statusCode": exc.status_code,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """
    Safely captures unhandled exceptions without leaking stack traces or credentials in production.
    """
    logger.error("Unhandled exception processing %s %s: %s", request.method, request.url.path, str(exc), exc_info=settings.DEBUG)
    
    # In development mode, provide clean error details; in production, keep generic
    detail_msg = str(exc) if settings.DEBUG else "Internal server error. Please try again later."
    
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "success": False,
            "message": "An unexpected error occurred while processing your request.",
            "detail": detail_msg if settings.DEBUG else None,
            "statusCode": 500,
        },
    )


# Root information endpoint
@app.get("/", tags=["System & Health"], summary="API Root Info")
def root_info() -> Dict[str, Any]:
    """
    Root endpoint directing clients to documentation and health status.
    """
    return {
        "name": settings.APP_NAME,
        "version": settings.VERSION,
        "status": "online",
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "health_check": f"{settings.API_V1_PREFIX}/health",
    }


# Register Centralized API Router (/api/v1)
app.include_router(api_router)
