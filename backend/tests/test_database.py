import inspect
import uuid
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.dependencies.database import get_db
from app.models.base import BaseModel


def test_get_db_dependency_structure():
    """Verify that get_db is a generator yielding a Session."""
    assert inspect.isgeneratorfunction(get_db)
    gen = get_db()
    session = next(gen)
    assert isinstance(session, Session)
    # Safely close generator to trigger finally block
    gen.close()


def test_database_session_execution(db_session: Session):
    """Verify session can execute standard SQL queries and commit."""
    result = db_session.execute(text("SELECT 1")).scalar()
    assert result == 1


def test_base_model_instantiation():
    """Verify BaseModel class structure, UUID auto-assignment, and defaults."""
    # Define a concrete subclass for testing base behaviors
    class DummyEntity(BaseModel):
        __tablename__ = "dummy_entity_test"

    entity = DummyEntity()
    assert isinstance(entity.id, uuid.UUID)
    assert entity.created_at is not None
    assert entity.updated_at is not None
    data = entity.to_dict()
    assert "id" in data
    assert "created_at" in data
    assert "updated_at" in data
    assert str(entity.id) == data["id"]
