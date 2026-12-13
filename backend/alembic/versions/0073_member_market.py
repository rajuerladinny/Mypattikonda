"""Private marketplace on members' posts."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0073"
down_revision = "0072"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("society_posts", sa.Column("market", postgresql.JSONB(), nullable=True))
    op.add_column("society_posts", sa.Column("market_photo", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    op.drop_column("society_posts", "market_photo")
    op.drop_column("society_posts", "market")
