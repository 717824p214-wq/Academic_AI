"""content versions history schema - B7-E

Revision ID: 007_content_versions
Revises: 006_content_database
Create Date: 2026-09-25 17:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '007_content_versions'
down_revision: Union[str, None] = '006_content_database'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'content_versions',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('content_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('contents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('version_number', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('status', sa.String(length=50), server_default='draft', nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('difficulty', sa.String(length=50), nullable=True),
        sa.Column('bloom_level', sa.String(length=50), nullable=True),
        sa.Column('language', sa.String(length=50), server_default='English', nullable=False),
        sa.Column('question_count', sa.Integer(), nullable=True),
        sa.Column('generation_config', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('content_data', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('content_id', 'version_number', name='uq_content_versions_content_version'),
    )

    op.create_index('ix_content_versions_content_id', 'content_versions', ['content_id'], unique=False)
    op.create_index('ix_content_versions_created_by', 'content_versions', ['created_by'], unique=False)
    op.create_index('ix_content_versions_version_number', 'content_versions', ['version_number'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_content_versions_version_number', table_name='content_versions')
    op.drop_index('ix_content_versions_created_by', table_name='content_versions')
    op.drop_index('ix_content_versions_content_id', table_name='content_versions')
    op.drop_table('content_versions')
