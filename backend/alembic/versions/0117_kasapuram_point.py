"""Kasapuram was about 7 km from its place, south-east of Guntakal instead of north of it (the district's site: 4 km
north). The new point is the village's bus stop in OpenStreetMap. A point an editor has set is left alone."""
from alembic import op

revision = "0117"
down_revision = "0116"
branch_labels = None
depends_on = None

MOVE = ("UPDATE places SET latitude = {0[0]}, longitude = {0[1]} WHERE slug = 'kasapuram' "
        "AND abs(latitude - {1[0]}) < 0.0001 AND abs(longitude - {1[1]}) < 0.0001")
OLD, NEW = (15.135, 77.395), (15.19462, 77.39192)


def upgrade():
    op.execute(MOVE.format(NEW, OLD))


def downgrade():
    op.execute(MOVE.format(OLD, NEW))
