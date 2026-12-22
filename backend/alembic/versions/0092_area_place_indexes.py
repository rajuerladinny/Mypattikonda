"""Faster lists of one category near a point."""
from alembic import op

revision = "0092"
down_revision = "0091"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_area_places_cat_geo", "area_places", ["location_id", "category", "lat", "lon"])
    op.create_index("ix_area_places_ref", "area_places", ["location_id", "ref_id"])


def downgrade():
    op.drop_index("ix_area_places_ref", "area_places")
    op.drop_index("ix_area_places_cat_geo", "area_places")
