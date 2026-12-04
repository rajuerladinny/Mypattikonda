"""Holidays and festivals: per state (or everywhere), each from a named list

Revision ID: 0038
Revises: 0037
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0038'
down_revision = '0037'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'holidays',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('state', sa.String(80), nullable=True),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('name_en', sa.String(160), nullable=False),
        sa.Column('name_te', sa.String(160), nullable=True),
        sa.Column('kind', sa.String(10), nullable=False, server_default='public'),
        sa.Column('source', sa.String(300), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='holiday_status'),
        sa.CheckConstraint("kind IN ('public', 'optional', 'bank', 'festival')", name='holiday_kind'),
    )
    op.create_index('ix_holidays_state', 'holidays', ['state'])
    op.create_index('ix_holidays_day', 'holidays', ['day'])


def downgrade() -> None:
    op.drop_table('holidays')
