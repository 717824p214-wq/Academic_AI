from typing import Generic, TypeVar, Optional, Any, Dict, List
from datetime import datetime, timezone
from pydantic import BaseModel, Field, ConfigDict

T = TypeVar("T")


class BaseSchema(BaseModel):
    """Base schema with ORM attribute extraction enabled."""
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class PaginationMeta(BaseModel):
    """Metadata for paginated collection responses."""
    page: int = Field(ge=1, default=1, description="Current page number")
    page_size: int = Field(ge=1, le=100, default=20, description="Items per page")
    total_items: int = Field(ge=0, default=0, description="Total number of items")
    total_pages: int = Field(ge=0, default=0, description="Total number of pages")
    has_next: bool = False
    has_prev: bool = False


class PaginatedResponse(BaseModel, Generic[T]):
    """Standardized response envelope for paginated collections."""
    items: List[T] = Field(default_factory=list)
    pagination: PaginationMeta


class ApiResponse(BaseModel, Generic[T]):
    """
    Standard API response envelope matching the existing React frontend client:
    src/api/types.ts:
      success: boolean
      data?: T
      message?: string
      errors?: Record<string, string[]>
      timestamp: string
    """
    success: bool = True
    data: Optional[T] = None
    message: Optional[str] = None
    errors: Optional[Dict[str, List[str]]] = None
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
