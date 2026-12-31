"""Which pages Bing was told about, and the version of each it was told."""
from alembic import op
import sqlalchemy as sa

revision = "0125"
down_revision = "0124"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("told_bing", sa.Column("page", sa.String(300), primary_key=True),
                    sa.Column("changed", sa.String(10)),
                    sa.Column("told_at", sa.DateTime(timezone=True), nullable=False))


def downgrade():
    op.drop_table("told_bing")
