"""Last dates for all of India: Kannada text next to the Telugu, so Bengaluru never shows a Telugu title."""
from alembic import op
import sqlalchemy as sa

revision = "0109"
down_revision = "0108"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("deadlines", sa.Column("title_kn", sa.String(240), nullable=True))
    op.add_column("deadlines", sa.Column("body_kn", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("deadlines", "body_kn")
    op.drop_column("deadlines", "title_kn")
