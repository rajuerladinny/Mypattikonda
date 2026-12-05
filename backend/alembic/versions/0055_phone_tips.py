"""Residents correct a shop's phone number

Revision ID: 0055
Revises: 0054
Create Date: 2026-12-05
"""
import sqlalchemy as sa
from alembic import op


revision = '0055'
down_revision = '0054'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'phone_tips',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_phone_tips_location'), nullable=False),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), nullable=False),
        sa.Column('phone', sa.String(15), nullable=True),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('applied_on', sa.Date(), nullable=True),
        sa.Column('previous_phone', sa.String(40), nullable=True),
        sa.UniqueConstraint('place_id', 'voter_hash', name='uq_phone_tips_voter'),
    )
    op.create_index('ix_phone_tips_location_id', 'phone_tips', ['location_id'])
    op.create_index('ix_phone_tips_place_id', 'phone_tips', ['place_id'])


def downgrade() -> None:
    op.drop_table('phone_tips')
