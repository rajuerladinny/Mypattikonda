"""Photo contest: a phone on a weak signal can send the same photo again without it being kept twice."""
import sqlalchemy as sa
from alembic import op

revision = "0118"
down_revision = "0117"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("contest_entries", sa.Column("send_id", sa.String(36)))


def downgrade():
    op.drop_column("contest_entries", "send_id")
