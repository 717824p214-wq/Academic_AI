import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty


class RefreshToken(BaseModel):
    """
    Refresh token model supporting secure JWT rotation and revocation.
    Stores cryptographic hashes of tokens (SHA-256) rather than raw tokens.
    """
    __tablename__ = "refresh_tokens"

    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    is_revoked: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="refresh_tokens")

    def is_valid(self, now: datetime) -> bool:
        """Check if refresh token is currently active and unexpired."""
        return not self.is_revoked and self.expires_at > now
