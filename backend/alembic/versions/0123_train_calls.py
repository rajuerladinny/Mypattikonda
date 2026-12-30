"""When a train reaches the main places after the town's station, and which of the town's stations it stops at."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0123"
down_revision = "0122"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("trains", sa.Column("calls", JSONB(), nullable=False, server_default="[]"))
    op.add_column("trains", sa.Column("station", sa.String(8), nullable=True))


def downgrade():
    op.drop_column("trains", "station")
    op.drop_column("trains", "calls")
