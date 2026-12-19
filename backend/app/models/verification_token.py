import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel

if TYPE_CHECKING:
    from app.models.faculty import Faculty


class VerificationToken(BaseModel):
    """
    Verification token model representing email verification or institution code authorization.
    Stores cryptographic hashes to prevent plaintext token compromise.
    """
    __tablename__ = "verification_tokens"

    faculty_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("faculties.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(
        String(255),
        index=True,
        nullable=False,
    )
    token_type: Mapped[str] = mapped_column(
        String(50),
        default="email",
        nullable=False,
    )  # "email" | "code"
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    is_used: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    used_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    faculty: Mapped["Faculty"] = relationship("Faculty", back_populates="verification_tokens")

    def is_valid(self, now: datetime) -> bool:
        """Check if verification token is unused and unexpired."""
        return not self.is_used and self.expires_at > now
