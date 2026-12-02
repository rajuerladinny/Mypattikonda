"""Index places by their village or city area (area filter on listings)

Revision ID: 0032
Revises: 0031
Create Date: 2026-12-02
"""
from alembic import op


revision = '0032'
down_revision = '0031'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index('ix_places_town_id', 'places', ['town_id'])


def downgrade() -> None:
    op.drop_index('ix_places_town_id', table_name='places')
