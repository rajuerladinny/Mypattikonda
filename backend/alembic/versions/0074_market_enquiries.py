"""Private, preset marketplace enquiries."""
import sqlalchemy as sa
from alembic import op

revision = "0074"
down_revision = "0073"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "market_enquiries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False, index=True),
        sa.Column("post_id", sa.Integer(), sa.ForeignKey("society_posts.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("asker_id", sa.Integer(), sa.ForeignKey("society_members.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("question", sa.String(16), nullable=False),
        sa.Column("reply", sa.String(16)),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("uq_market_pending", "market_enquiries", ["post_id", "asker_id"],
                    unique=True, postgresql_where=sa.text("reply IS NULL"))


def downgrade() -> None:
    op.drop_table("market_enquiries")
