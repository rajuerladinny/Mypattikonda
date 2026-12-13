"""One active private pickup per listing."""
import sqlalchemy as sa
from alembic import op

revision = "0075"
down_revision = "0074"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "market_pickups",
        sa.Column("post_id", sa.Integer(), sa.ForeignKey("society_posts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False, index=True),
        sa.Column("enquiry_id", sa.Integer(), sa.ForeignKey("market_enquiries.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("version", sa.String(32), nullable=False),
        sa.Column("area", sa.String(16), nullable=False),
        sa.Column("start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed", sa.Boolean(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("market_pickups")
