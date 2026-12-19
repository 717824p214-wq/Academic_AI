"""document chunk embeddings and vector storage schema - B12-C

Revision ID: 009_document_chunk_embeddings
Revises: 008_document_chunks
Create Date: 2026-09-25 20:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '009_document_chunk_embeddings'
down_revision: Union[str, None] = '008_document_chunks'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Enable pgvector extension if not already present
    op.execute("CREATE EXTENSION IF NOT EXISTS vector;")

    # 2. Add embedding vector and safe metadata columns to document_chunks
    # Vector dimensionality is configured to 768 to support verified embedding models
    op.execute("ALTER TABLE document_chunks ADD COLUMN IF NOT EXISTS embedding vector(768);")
    op.add_column('document_chunks', sa.Column('embedding_model', sa.String(length=100), nullable=True))
    op.add_column('document_chunks', sa.Column('embedding_dimensions', sa.Integer(), nullable=True))
    op.add_column('document_chunks', sa.Column('embedded_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    # Remove metadata and vector columns from document_chunks
    op.drop_column('document_chunks', 'embedded_at')
    op.drop_column('document_chunks', 'embedding_dimensions')
    op.drop_column('document_chunks', 'embedding_model')
    op.execute("ALTER TABLE document_chunks DROP COLUMN IF EXISTS embedding;")
