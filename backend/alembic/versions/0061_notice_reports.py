"""Residents can report a problem (power cut, no water, road blocked). It arrives as a draft notice; the
phone or email they leave for a follow-up is kept in its own column, which is never shown publicly.

Revision ID: 0061
Revises: 0060
Create Date: 2026-12-11
"""
import sqlalchemy as sa
from alembic import op

revision = '0061'
down_revision = '0060'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('notices', sa.Column('reporter_contact', sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column('notices', 'reporter_contact')
