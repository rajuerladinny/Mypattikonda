"""Rentals: deposit, bedrooms, who a PG is for, and owner or broker on "to rent" board posts

Revision ID: 0035
Revises: 0034
Create Date: 2026-12-03
"""
import sqlalchemy as sa
from alembic import op


revision = '0035'
down_revision = '0034'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('classifieds', sa.Column('deposit_rupees', sa.Integer(), nullable=True))
    op.add_column('classifieds', sa.Column('bedrooms', sa.SmallInteger(), nullable=True))
    op.add_column('classifieds', sa.Column('for_whom', sa.String(10), nullable=True))
    op.add_column('classifieds', sa.Column('by_owner', sa.Boolean(), nullable=True))
    op.create_check_constraint('classified_deposit', 'classifieds', 'deposit_rupees IS NULL OR deposit_rupees >= 0')


def downgrade() -> None:
    op.drop_constraint('classified_deposit', 'classifieds', type_='check')
    for c in ('by_owner', 'for_whom', 'bedrooms', 'deposit_rupees'):
        op.drop_column('classifieds', c)
