"""source documents and PDF management schema

Revision ID: 005_source_documents
Revises: 004_course_structure
Create Date: 2026-09-25 15:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '005_source_documents'
down_revision: Union[str, None] = '004_course_structure'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'source_documents',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('course_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('courses.id', ondelete='SET NULL'), nullable=True),
        sa.Column('file_name', sa.String(length=255), nullable=False),
        sa.Column('stored_file_name', sa.String(length=255), nullable=False),
        sa.Column('file_type', sa.String(length=50), server_default='pdf', nullable=False),
        sa.Column('mime_type', sa.String(length=100), server_default='application/pdf', nullable=False),
        sa.Column('file_size', sa.BigInteger(), nullable=False),
        sa.Column('storage_key', sa.String(length=500), nullable=False),
        sa.Column('checksum_sha256', sa.String(length=64), nullable=False),
        sa.Column('purpose', sa.String(length=100), server_default='general_academic_source', nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('status', sa.String(length=50), server_default='active', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_index('ix_source_documents_faculty_id', 'source_documents', ['faculty_id'], unique=False)
    op.create_index('ix_source_documents_course_id', 'source_documents', ['course_id'], unique=False)
    op.create_index('ix_source_documents_status', 'source_documents', ['status'], unique=False)
    op.create_index('ix_source_documents_purpose', 'source_documents', ['purpose'], unique=False)
    op.create_index('ix_source_documents_checksum_sha256', 'source_documents', ['checksum_sha256'], unique=False)
    op.create_index('ix_source_documents_faculty_status', 'source_documents', ['faculty_id', 'status'], unique=False)
    op.create_index('ix_source_documents_faculty_course', 'source_documents', ['faculty_id', 'course_id'], unique=False)
    op.create_index('ix_source_documents_uploaded_at', 'source_documents', ['created_at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_source_documents_uploaded_at', table_name='source_documents')
    op.drop_index('ix_source_documents_faculty_course', table_name='source_documents')
    op.drop_index('ix_source_documents_faculty_status', table_name='source_documents')
    op.drop_index('ix_source_documents_checksum_sha256', table_name='source_documents')
    op.drop_index('ix_source_documents_purpose', table_name='source_documents')
    op.drop_index('ix_source_documents_status', table_name='source_documents')
    op.drop_index('ix_source_documents_course_id', table_name='source_documents')
    op.drop_index('ix_source_documents_faculty_id', table_name='source_documents')
    op.drop_table('source_documents')
