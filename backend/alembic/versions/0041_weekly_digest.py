"""Weekly digest: "This week in <town>", prepared and published by editors

Revision ID: 0041
Revises: 0040
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0041'
down_revision = '0040'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'weekly_digests',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_weekly_digests_location'), nullable=False),
        sa.Column('week_start', sa.Date(), nullable=False),
        sa.Column('text_en', sa.Text(), nullable=False),
        sa.Column('text_te', sa.Text(), nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='digest_status'),
        sa.UniqueConstraint('location_id', 'week_start', name='digest_week'),
    )
    op.create_index('ix_weekly_digests_location_id', 'weekly_digests', ['location_id'])


def downgrade() -> None:
    op.drop_table('weekly_digests')
