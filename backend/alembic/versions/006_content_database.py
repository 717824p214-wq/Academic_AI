"""content database schema - B7-A foundation

Revision ID: 006_content_database
Revises: 005_source_documents
Create Date: 2026-09-25 16:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '006_content_database'
down_revision: Union[str, None] = '005_source_documents'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. contents table
    op.create_table(
        'contents',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('course_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('courses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('content_type', sa.String(length=50), nullable=False),
        sa.Column('status', sa.String(length=50), server_default='draft', nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('difficulty', sa.String(length=50), nullable=True),
        sa.Column('bloom_level', sa.String(length=50), nullable=True),
        sa.Column('language', sa.String(length=50), server_default='English', nullable=False),
        sa.Column('question_count', sa.Integer(), nullable=True),
        sa.Column('generation_config', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('content_data', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('version_number', sa.Integer(), server_default='1', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_index('ix_contents_faculty_id', 'contents', ['faculty_id'], unique=False)
    op.create_index('ix_contents_course_id', 'contents', ['course_id'], unique=False)
    op.create_index('ix_contents_content_type', 'contents', ['content_type'], unique=False)
    op.create_index('ix_contents_status', 'contents', ['status'], unique=False)
    op.create_index('ix_contents_faculty_status', 'contents', ['faculty_id', 'status'], unique=False)
    op.create_index('ix_contents_faculty_type', 'contents', ['faculty_id', 'content_type'], unique=False)
    op.create_index('ix_contents_faculty_course', 'contents', ['faculty_id', 'course_id'], unique=False)
    op.create_index('ix_contents_faculty_created', 'contents', ['faculty_id', 'created_at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_contents_faculty_created', table_name='contents')
    op.drop_index('ix_contents_faculty_course', table_name='contents')
    op.drop_index('ix_contents_faculty_type', table_name='contents')
    op.drop_index('ix_contents_faculty_status', table_name='contents')
    op.drop_index('ix_contents_status', table_name='contents')
    op.drop_index('ix_contents_content_type', table_name='contents')
    op.drop_index('ix_contents_course_id', table_name='contents')
    op.drop_index('ix_contents_faculty_id', table_name='contents')
    op.drop_table('contents')

