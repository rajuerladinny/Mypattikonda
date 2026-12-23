"""Notes on places whose owner was invited, and a count of visits from the invitations."""
from alembic import op
import sqlalchemy as sa

revision = "0111"
down_revision = "0110"
branch_labels = None
depends_on = None
OLD = "'offer', 'sponsor', 'featured', 'place', 'board', 'job', 'share', 'card', 'message'"


def upgrade():
    op.create_table(
        "owner_invites",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ref_id", sa.String(64), nullable=False),
        sa.Column("mark", sa.String(10), nullable=False),
        sa.Column("marked_on", sa.Date(), nullable=False),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_owner_invites_location"), nullable=False),
        sa.UniqueConstraint("location_id", "ref_id", name="uq_owner_invite"),
        sa.CheckConstraint("mark IN ('invited', 'refused', 'closed')", name="owner_invite_mark"),
    )
    op.create_index("ix_owner_invites_location_id", "owner_invites", ["location_id"])
    op.drop_constraint("promo_kind", "promo_stats", type_="check")
    op.create_check_constraint("promo_kind", "promo_stats", f"kind IN ({OLD}, 'invite')")


def downgrade():
    op.execute("DELETE FROM promo_stats WHERE kind = 'invite'")
    op.drop_constraint("promo_kind", "promo_stats", type_="check")
    op.create_check_constraint("promo_kind", "promo_stats", f"kind IN ({OLD})")
    op.drop_table("owner_invites")
