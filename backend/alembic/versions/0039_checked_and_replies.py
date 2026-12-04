"""Last-checked date on emergency numbers; a public reply on reports people sent

Revision ID: 0039
Revises: 0038
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0039'
down_revision = '0038'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('essential_numbers', sa.Column('checked_on', sa.Date(), nullable=True))
    op.add_column('submissions', sa.Column('public_reply', sa.String(300), nullable=True))


def downgrade() -> None:
    op.drop_column('submissions', 'public_reply')
    op.drop_column('essential_numbers', 'checked_on')
