"""The activity log records the town of each change, so an editor sees their own town's changes only."""
from alembic import op
import sqlalchemy as sa

revision = "0102"
down_revision = "0101"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("audit_log", sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="CASCADE", name="fk_audit_log_location"), nullable=True))
    op.create_index("ix_audit_log_location_id", "audit_log", ["location_id"])


def downgrade():
    op.drop_column("audit_log", "location_id")
