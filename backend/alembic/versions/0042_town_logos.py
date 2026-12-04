"""Each town's own emblem: an admin's choice of picture and colour (empty: the built-in one)

Revision ID: 0042
Revises: 0041
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB


revision = '0042'
down_revision = '0041'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('locations', sa.Column('logo', JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column('locations', 'logo')
