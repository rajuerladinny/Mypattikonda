"""Pattikonda's centre was about 2 km east of the town. The new point is the town's own point in
OpenStreetMap, 340 m from the bus stand. Distances, the map, weather and "nearest town" use it. A point an editor has
set is left alone."""
from alembic import op

revision = "0119"
down_revision = "0118"
branch_labels = None
depends_on = None

MOVE = ("UPDATE locations SET latitude = {0[0]}, longitude = {0[1]} WHERE slug = 'pattikonda' "
        "AND abs(latitude - {1[0]}) < 0.0001 AND abs(longitude - {1[1]}) < 0.0001")
OLD, NEW = (15.40, 77.52), (15.39542, 77.50140)


def upgrade():
    op.execute(MOVE.format(NEW, OLD))


def downgrade():
    op.execute(MOVE.format(OLD, NEW))
