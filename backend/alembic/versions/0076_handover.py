"""Independent pickup acknowledgements and a private completion timestamp."""
import sqlalchemy as sa
from alembic import op

revision = "0076"
down_revision = "0075"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for party in ("author_done", "asker_done"):
        op.add_column("market_pickups", sa.Column(party, sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("market_enquiries", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("market_enquiries", "completed_at")
    for party in ("author_done", "asker_done"):
        op.drop_column("market_pickups", party)
