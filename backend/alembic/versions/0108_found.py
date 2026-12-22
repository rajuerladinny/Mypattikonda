"""Being found: pages Google and Bing have read, and how people arrive (app/found.py). Nothing about a person."""
from alembic import op
import sqlalchemy as sa

revision = "0108"
down_revision = "0107"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "search_reads",
        sa.Column("bot", sa.String(10), primary_key=True),
        sa.Column("page", sa.String(300), primary_key=True),
        sa.Column("reads", sa.Integer(), nullable=False),
        sa.Column("first_read", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_read", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.SmallInteger(), nullable=False),
    )
    op.create_table(
        "arrivals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id"), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("source", sa.String(12), nullable=False),
        sa.Column("path", sa.String(200), nullable=False),
        sa.Column("people", sa.Integer(), nullable=False),
        sa.UniqueConstraint("location_id", "day", "source", "path", name="uq_arrival"),
    )
    op.create_index("ix_arrivals_location_id", "arrivals", ["location_id"])
    op.create_index("ix_arrivals_day", "arrivals", ["day"])


def downgrade():
    op.drop_table("arrivals")
    op.drop_table("search_reads")
