"""Index area places by position, for /api/nearby over a whole city's list (data/places/city)."""
from alembic import op

revision = "0088"
down_revision = "0087"
branch_labels = depends_on = None


def upgrade():
    op.create_index("ix_area_places_geo", "area_places", ["location_id", "lat", "lon"])


def downgrade():
    op.drop_index("ix_area_places_geo", table_name="area_places")
