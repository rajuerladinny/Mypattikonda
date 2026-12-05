"""Residents confirm bus timings and local phone numbers ("Still right")

Revision ID: 0051
Revises: 0050
Create Date: 2026-12-05
"""
import sqlalchemy as sa
from alembic import op


revision = '0051'
down_revision = '0050'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'record_confirms',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_record_confirms_location'), nullable=False),
        sa.Column('kind', sa.String(10), nullable=False),
        sa.Column('record_id', sa.Integer(), nullable=False),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.UniqueConstraint('kind', 'record_id', 'voter_hash', name='uq_record_confirms_voter'),
        sa.CheckConstraint("kind in ('bus', 'number')", name='record_confirm_kind'),
    )
    op.create_index('ix_record_confirms_location_id', 'record_confirms', ['location_id'])
    op.create_index('ix_record_confirms_record_id', 'record_confirms', ['record_id'])


def downgrade() -> None:
    op.drop_table('record_confirms')
