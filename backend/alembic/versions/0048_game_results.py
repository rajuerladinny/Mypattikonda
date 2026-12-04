"""Padham, the daily word game: anonymous results for the town's "played today" numbers

Revision ID: 0048
Revises: 0047
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0048'
down_revision = '0047'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'game_results',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_game_results_location'), nullable=False),
        sa.Column('game', sa.String(20), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('seconds', sa.Integer(), nullable=False),
        sa.Column('hints', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_game_results_location_id', 'game_results', ['location_id'])
    op.create_index('ix_game_results_day', 'game_results', ['location_id', 'game', 'day'])


def downgrade() -> None:
    op.drop_table('game_results')
