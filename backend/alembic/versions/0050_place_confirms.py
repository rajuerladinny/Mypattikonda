"""Residents confirm listings ("Still right"): three different phones renew the last-checked date

Revision ID: 0050
Revises: 0049
Create Date: 2026-12-05
"""
import sqlalchemy as sa
from alembic import op


revision = '0050'
down_revision = '0049'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'place_confirms',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_place_confirms_location'), nullable=False),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), nullable=False),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.UniqueConstraint('place_id', 'voter_hash', name='uq_place_confirms_voter'),
    )
    op.create_index('ix_place_confirms_location_id', 'place_confirms', ['location_id'])
    op.create_index('ix_place_confirms_place_id', 'place_confirms', ['place_id'])


def downgrade() -> None:
    op.drop_table('place_confirms')
