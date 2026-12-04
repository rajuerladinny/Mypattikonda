"""Clinic token: today's token number on each doctor, updated from a private link

Revision ID: 0040
Revises: 0039
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0040'
down_revision = '0039'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('doctors', sa.Column('token_hash', sa.String(64), nullable=True, unique=True))
    op.add_column('doctors', sa.Column('token_day', sa.Date(), nullable=True))
    op.add_column('doctors', sa.Column('token_now', sa.Integer(), nullable=True))
    op.add_column('doctors', sa.Column('token_state', sa.String(10), nullable=True))
    op.add_column('doctors', sa.Column('token_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for c in ('token_at', 'token_state', 'token_now', 'token_day', 'token_hash'):
        op.drop_column('doctors', c)
