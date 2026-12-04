"""Shop delivery areas: the villages or city areas a listing delivers to

Revision ID: 0036
Revises: 0035
Create Date: 2026-12-03
"""
import sqlalchemy as sa
from alembic import op


revision = '0036'
down_revision = '0035'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'place_delivery_areas',
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('town_id', sa.Integer(), sa.ForeignKey('towns.id', ondelete='CASCADE'), primary_key=True),
    )
    op.create_index('ix_place_delivery_areas_town_id', 'place_delivery_areas', ['town_id'])


def downgrade() -> None:
    op.drop_index('ix_place_delivery_areas_town_id', table_name='place_delivery_areas')
    op.drop_table('place_delivery_areas')
