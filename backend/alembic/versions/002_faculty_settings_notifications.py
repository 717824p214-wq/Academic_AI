"""faculty settings and notifications schema

Revision ID: 002_settings_notifs
Revises: 001_faculty_auth
Create Date: 2026-09-25 11:35:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '002_settings_notifs'
down_revision: Union[str, None] = '001_faculty_auth'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create 'faculty_settings' table
    op.create_table(
        'faculty_settings',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('theme', sa.String(length=20), server_default='light', nullable=False),
        sa.Column('email_notifications', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('content_generation_notifications', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('assessment_notifications', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('system_notifications', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('default_difficulty', sa.String(length=20), server_default='medium', nullable=False),
        sa.Column('default_content_language', sa.String(length=50), server_default='English', nullable=False),
        sa.Column('default_question_style', sa.String(length=50), server_default='bloom-aligned', nullable=False),
        sa.Column('enable_bloom_taxonomy_tags', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('auto_save_drafts', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_faculty_settings_faculty_id', 'faculty_settings', ['faculty_id'], unique=True)

    # 2. Create 'notifications' table
    op.create_table(
        'notifications',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('faculty_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('faculties.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('type', sa.String(length=50), server_default='info', nullable=False),
        sa.Column('is_read', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('action_url', sa.String(length=500), nullable=True),
        sa.Column('action_label', sa.String(length=100), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_notifications_faculty_id', 'notifications', ['faculty_id'], unique=False)
    op.create_index('ix_notifications_is_read', 'notifications', ['is_read'], unique=False)
    op.create_index('ix_notifications_faculty_unread', 'notifications', ['faculty_id', 'is_read'], unique=False)


def downgrade() -> None:
    op.drop_table('notifications')
    op.drop_table('faculty_settings')
