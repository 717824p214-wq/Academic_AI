from typing import List, Union, Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import json


class Settings(BaseSettings):
    """
    Application Settings configured via environment variables.
    Supports development, testing, and production environments.
    """
    # Application Metadata
    APP_NAME: str = "EduGen Faculty API"
    APP_ENV: str = "development"
    DEBUG: bool = True
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"

    # Server Configuration
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # PostgreSQL Database Configuration
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/edugen"
    DB_ECHO: bool = False
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT: int = 30

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def assemble_db_url(cls, v: str) -> str:
        if isinstance(v, str):
            v_stripped = v.strip()
            if v_stripped.startswith("postgres://"):
                return "postgresql+psycopg://" + v_stripped[len("postgres://"):]
            elif v_stripped.startswith("postgresql://") and not v_stripped.startswith("postgresql+psycopg://") and not v_stripped.startswith("postgresql+psycopg2://"):
                return "postgresql+psycopg://" + v_stripped[len("postgresql://"):]
            return v_stripped
        return v

    # Security & JWT
    SECRET_KEY: str = "change-this-in-development-to-a-secure-secret-key-32-chars-minimum"
    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_MIN_LENGTH: int = 8
    EMAIL_VERIFICATION_EXPIRE_MINUTES: int = 1440  # 24 hours
    DEFAULT_VERIFICATION_CODE: str = "EDUGEN2026"

    @property
    def effective_jwt_secret(self) -> str:
        return self.JWT_SECRET_KEY if self.JWT_SECRET_KEY else self.SECRET_KEY

    # CORS Configuration
    CORS_ORIGINS: Union[str, List[str]] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ]

    # File Storage Configuration (Module B6: Source Documents & PDF Management)
    STORAGE_BACKEND: str = "local"  # "local" | "supabase"
    LOCAL_STORAGE_PATH: str = "/tmp/edugen_storage"
    MAX_SOURCE_DOCUMENT_SIZE_MB: int = 20
    ALLOWED_SOURCE_DOCUMENT_EXTENSIONS: List[str] = [".pdf"]
    ALLOWED_SOURCE_DOCUMENT_MIME_TYPES: List[str] = ["application/pdf"]

    # Optional Production Supabase Storage Adapter Settings (Server-side only)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_STORAGE_BUCKET: str = "source-documents"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        elif isinstance(v, (list, tuple)):
            return [str(origin).strip() for origin in v]
        return ["*"]

    # AI Generation Configuration (Module B11: Real Gemini & Mock Provider)
    AI_PROVIDER: str = "mock"  # "mock" | "gemini"
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-3.8-flash"
    GEMINI_API_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    GEMINI_TIMEOUT_SECONDS: int = 30

    # Document Chunking Configuration (Module B12-B: Persistent Chunk Foundation)
    DOCUMENT_CHUNK_SIZE: int = 4000
    DOCUMENT_CHUNK_OVERLAP: int = 400

    # Vector Embeddings Configuration (Module B12-C: Embeddings & Vector Storage Foundation)
    EMBEDDING_PROVIDER: str = "mock"  # "mock" | "gemini"
    EMBEDDING_MODEL: str = "gemini-embedding-001"
    EMBEDDING_DIMENSIONS: int = 768
    EMBEDDING_TIMEOUT_SECONDS: int = 30

    @field_validator("EMBEDDING_DIMENSIONS")
    @classmethod
    def validate_embedding_dimensions(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("EMBEDDING_DIMENSIONS must be greater than 0")
        return v

    @field_validator("DOCUMENT_CHUNK_SIZE")
    @classmethod
    def validate_chunk_size(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("DOCUMENT_CHUNK_SIZE must be greater than 0")
        return v


    @field_validator("DOCUMENT_CHUNK_OVERLAP")
    @classmethod
    def validate_chunk_overlap(cls, v: int, info) -> int:
        if v < 0:
            raise ValueError("DOCUMENT_CHUNK_OVERLAP must be non-negative")
        chunk_size = info.data.get("DOCUMENT_CHUNK_SIZE", 4000)
        if v >= chunk_size:
            raise ValueError("DOCUMENT_CHUNK_OVERLAP must be smaller than DOCUMENT_CHUNK_SIZE")
        return v

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() == "production"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
