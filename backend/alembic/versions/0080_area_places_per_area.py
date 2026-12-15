"""A place can belong to two nearby areas: unique per (town, area, place) instead of (town, place)

Revision ID: 0080
Revises: 0079
Create Date: 2026-12-15
"""
from alembic import op

revision = "0080"
down_revision = "0079"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("uq_area_places_ref", "area_places", type_="unique")
    op.create_unique_constraint("uq_area_places_area_ref", "area_places", ["location_id", "area", "ref_id"])


def downgrade() -> None:
    op.drop_constraint("uq_area_places_area_ref", "area_places", type_="unique")
    op.create_unique_constraint("uq_area_places_ref", "area_places", ["location_id", "ref_id"])
