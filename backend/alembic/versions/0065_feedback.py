"""Visitor feedback: emoji rating, what to add next, optional note. Editors only.

Revision ID: 0065
Revises: 0064
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0065'
down_revision = '0064'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'feedback',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_feedback_location'), nullable=False, index=True),
        sa.Column('rating', sa.Integer(), nullable=False),
        sa.Column('wants', postgresql.ARRAY(sa.String(20)), server_default='{}', nullable=False),
        sa.Column('body', sa.Text(), nullable=True),
        sa.Column('page', sa.String(120), nullable=True),
        sa.Column('name', sa.String(80), nullable=True),
        sa.Column('contact_phone', sa.String(20), nullable=True),
        sa.Column('lang', sa.String(2), nullable=False, server_default='te'),
        sa.Column('done', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False, index=True),
        sa.CheckConstraint('rating BETWEEN 1 AND 4', name='feedback_rating'),
    )


def downgrade() -> None:
    op.drop_table('feedback')
