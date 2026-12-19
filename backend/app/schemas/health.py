from typing import Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Health check response schema."""
    status: str = Field(default="ok", description="Operational status of the API")
    service: str = Field(default="EduGen Faculty API", description="Name of the service")
    version: Optional[str] = Field(default="1.0.0", description="Semantic API version")
    environment: Optional[str] = Field(default="development", description="Current operating environment")


class DatabaseHealthResponse(BaseModel):
    """Database connectivity health check response schema."""
    status: str = Field(default="ok", description="Health status indicator")
    database: str = Field(default="connected", description="PostgreSQL connection state")
    dialect: Optional[str] = Field(default="postgresql", description="Database dialect")
