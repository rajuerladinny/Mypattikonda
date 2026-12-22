"""When feedback was dealt with, when a member was removed and when an editor's account was closed (app/retention.py)."""
from alembic import op
import sqlalchemy as sa

revision = "0103"
down_revision = "0102"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("feedback", sa.Column("done_on", sa.Date(), nullable=True))
    op.add_column("society_members", sa.Column("removed_on", sa.Date(), nullable=True))
    op.add_column("admin_users", sa.Column("closed_on", sa.Date(), nullable=True))
    # Already dealt with: the time to keep them starts now.
    op.execute("UPDATE feedback SET done_on = CURRENT_DATE WHERE done")
    op.execute("UPDATE society_members SET removed_on = CURRENT_DATE WHERE status = 'removed'")


def downgrade():
    op.drop_column("admin_users", "closed_on")
    op.drop_column("society_members", "removed_on")
    op.drop_column("feedback", "done_on")
