"""Annavaram's temple stood 2 km west of its hill, 1.4 km from any road. The new point is the temple in OpenStreetMap
(way 254457587). A point an editor has set is left alone."""
from alembic import op

revision = "0122"
down_revision = "0121"
branch_labels = None
depends_on = None

MOVE = ("UPDATE places SET latitude = {0[0]}, longitude = {0[1]} WHERE slug = 'annavaram-satyanarayana' "
        "AND abs(latitude - {1[0]}) < 0.0001 AND abs(longitude - {1[1]}) < 0.0001")
OLD, NEW = (17.2833, 82.3833), (17.28336, 82.40253)


def upgrade():
    op.execute(MOVE.format(NEW, OLD))


def downgrade():
    op.execute(MOVE.format(OLD, NEW))
