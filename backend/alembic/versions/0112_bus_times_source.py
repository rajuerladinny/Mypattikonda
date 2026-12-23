"""Bus routes say where their times were read: the stand's board, its enquiry counter or the operator."""
from alembic import op
import sqlalchemy as sa

revision = "0112"
down_revision = "0111"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("bus_routes", sa.Column("times_source", sa.String(10), nullable=True))
    op.create_check_constraint("bus_route_source", "bus_routes", "times_source IN ('board', 'counter', 'operator')")


def downgrade():
    op.drop_constraint("bus_route_source", "bus_routes", type_="check")
    op.drop_column("bus_routes", "times_source")
