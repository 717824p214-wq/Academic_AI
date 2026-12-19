"""document chunks persistent foundation schema - B12-B

Revision ID: 008_document_chunks
Revises: 007_content_versions
Create Date: 2026-09-25 18:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '008_document_chunks'
down_revision: Union[str, None] = '007_content_versions'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'document_chunks',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('source_document_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('source_documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('course_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('courses.id', ondelete='SET NULL'), nullable=True),
        sa.Column('chunk_index', sa.Integer(), nullable=False),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('page_start', sa.Integer(), nullable=False),
        sa.Column('page_end', sa.Integer(), nullable=False),
        sa.Column('character_count', sa.Integer(), nullable=False),
        sa.Column('word_count', sa.Integer(), nullable=False),
        sa.Column('checksum_sha256', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('source_document_id', 'chunk_index', name='uq_document_chunks_doc_chunk_index'),
    )

    op.create_index('ix_document_chunks_source_document_id', 'document_chunks', ['source_document_id'], unique=False)
    op.create_index('ix_document_chunks_faculty_id', 'document_chunks', ['faculty_id'], unique=False)
    op.create_index('ix_document_chunks_course_id', 'document_chunks', ['course_id'], unique=False)
    op.create_index('ix_document_chunks_doc_chunk_index', 'document_chunks', ['source_document_id', 'chunk_index'], unique=False)
    op.create_index('ix_document_chunks_faculty_source_doc', 'document_chunks', ['faculty_id', 'source_document_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_document_chunks_faculty_source_doc', table_name='document_chunks')
    op.drop_index('ix_document_chunks_doc_chunk_index', table_name='document_chunks')
    op.drop_index('ix_document_chunks_course_id', table_name='document_chunks')
    op.drop_index('ix_document_chunks_faculty_id', table_name='document_chunks')
    op.drop_index('ix_document_chunks_source_document_id', table_name='document_chunks')
    op.drop_table('document_chunks')
