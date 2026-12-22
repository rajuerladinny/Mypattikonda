"""Requests to delete everything kept under a phone number (app/routers/data_requests.py)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0104"
down_revision = "0103"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "data_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reference", sa.String(12), nullable=False, unique=True),
        sa.Column("phone_sealed", sa.Text(), nullable=False),
        sa.Column("phone_hash", sa.String(64), nullable=False),
        sa.Column("note", sa.Text()),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("needs_admin", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("removed", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("closed_on", sa.Date()),
        sa.Column("closed_by_id", sa.Integer(), sa.ForeignKey("admin_users.id", ondelete="SET NULL")),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_data_requests_location"), nullable=False),
        sa.CheckConstraint("status IN ('open', 'done', 'refused')", name="data_request_status"),
    )
    op.create_index("ix_data_requests_location_id", "data_requests", ["location_id"])
    op.create_index("uq_data_requests_open", "data_requests", ["location_id", "phone_hash"], unique=True, postgresql_where=sa.text("status = 'open'"))


def downgrade():
    op.drop_table("data_requests")
