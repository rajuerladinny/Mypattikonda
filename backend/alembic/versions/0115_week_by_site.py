"""Whether the site wrote this week's page itself (and may refresh it) or an editor saved it."""
from alembic import op
import sqlalchemy as sa

revision = "0115"
down_revision = "0114"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("weekly_digests", sa.Column("by_site", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    op.drop_column("weekly_digests", "by_site")
