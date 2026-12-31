"""Daily counts and response bytes for fixed traffic groups."""
from alembic import op
import sqlalchemy as sa

revision = "0126"
down_revision = "0125"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("health_days", sa.Column("transfer", sa.ARRAY(sa.BigInteger()), nullable=True))


def downgrade():
    op.drop_column("health_days", "transfer")
