"""Towns that fill themselves in: residents check imported places, and report bus times

Revision ID: 0054
Revises: 0053
Create Date: 2026-12-05
"""
import sqlalchemy as sa
from alembic import op


revision = '0054'
down_revision = '0053'
branch_labels = None
depends_on = None


def _loc(table: str) -> sa.Column:
    return sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name=f'fk_{table}_location'), nullable=False)


def upgrade() -> None:
    op.create_table(
        'place_checks',
        sa.Column('id', sa.Integer(), primary_key=True),
        _loc('place_checks'),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), nullable=False),
        sa.Column('answer', sa.String(3), nullable=False),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.UniqueConstraint('place_id', 'voter_hash', name='uq_place_checks_voter'),
        sa.CheckConstraint("answer IN ('yes', 'no')", name='place_check_answer'),
    )
    op.create_index('ix_place_checks_location_id', 'place_checks', ['location_id'])
    op.create_index('ix_place_checks_place_id', 'place_checks', ['place_id'])
    op.create_table(
        'bus_time_tips',
        sa.Column('id', sa.Integer(), primary_key=True),
        _loc('bus_time_tips'),
        sa.Column('destination_key', sa.String(120), nullable=False),
        sa.Column('departs', sa.Time(), nullable=False),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('added_departure_id', sa.Integer(), sa.ForeignKey('bus_departures.id', ondelete='SET NULL'), nullable=True),
        sa.UniqueConstraint('location_id', 'destination_key', 'departs', 'voter_hash', name='uq_bus_time_tip'),
    )
    op.create_index('ix_bus_time_tips_location_id', 'bus_time_tips', ['location_id'])
    op.create_index('ix_bus_time_tips_destination_key', 'bus_time_tips', ['destination_key'])


def downgrade() -> None:
    op.drop_table('bus_time_tips')
    op.drop_table('place_checks')
