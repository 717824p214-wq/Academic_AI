"""courses schema

Revision ID: 003_courses
Revises: 002_settings_notifs
Create Date: 2026-09-25 12:45:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '003_courses'
down_revision: Union[str, None] = '002_settings_notifs'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'courses',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('course_code', sa.String(length=50), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('department', sa.String(length=255), nullable=False),
        sa.Column('program', sa.String(length=255), nullable=True),
        sa.Column('semester', sa.String(length=50), nullable=True),
        sa.Column('academic_year', sa.String(length=50), nullable=True),
        sa.Column('credits', sa.Integer(), server_default='3', nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('syllabus', sa.Text(), nullable=True),
        sa.Column('status', sa.String(length=20), server_default='active', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('faculty_id', 'course_code', name='uq_faculty_course_code'),
    )
    op.create_index('ix_courses_faculty_id', 'courses', ['faculty_id'], unique=False)
    op.create_index('ix_courses_course_code', 'courses', ['course_code'], unique=False)
    op.create_index('ix_courses_title', 'courses', ['title'], unique=False)
    op.create_index('ix_courses_status', 'courses', ['status'], unique=False)
    op.create_index('ix_courses_faculty_status', 'courses', ['faculty_id', 'status'], unique=False)


def downgrade() -> None:
    op.drop_table('courses')
