"""Shop owners: take enquiries (their own switch), and count visits from their printed card and shared messages."""
from alembic import op
import sqlalchemy as sa

revision = "0097"
down_revision = "0096"
branch_labels = None
depends_on = None

OLD = "'offer', 'sponsor', 'featured', 'place', 'board', 'job', 'share'"


def upgrade():
    op.add_column("places", sa.Column("enquiries_on", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.drop_constraint("promo_kind", "promo_stats", type_="check")
    op.create_check_constraint("promo_kind", "promo_stats", f"kind IN ({OLD}, 'card', 'message')")


def downgrade():
    op.execute("DELETE FROM promo_stats WHERE kind IN ('card', 'message')")
    op.drop_constraint("promo_kind", "promo_stats", type_="check")
    op.create_check_constraint("promo_kind", "promo_stats", f"kind IN ({OLD})")
    op.drop_column("places", "enquiries_on")
