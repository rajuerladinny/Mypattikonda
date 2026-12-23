"""Timings temples and clinics send about themselves, waiting for an editor's call."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0113"
down_revision = "0112"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "timing_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("place", sa.String(160), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("hours", postgresql.JSONB(), nullable=False),
        sa.Column("note", sa.String(300)),
        sa.Column("role", sa.String(10), nullable=False),
        sa.Column("phone_sealed", sa.Text(), nullable=False),
        sa.Column("phone_hash", sa.String(64), nullable=False),
        sa.Column("doctor", sa.String(160)),
        sa.Column("qualification", sa.String(160)),
        sa.Column("specialty", sa.String(40)),
        sa.Column("public_phone", sa.String(40)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_timing_reports_location"), nullable=False),
        sa.CheckConstraint("kind IN ('worship', 'clinic')", name="timing_report_kind"),
        sa.CheckConstraint("role IN ('priest', 'committee', 'doctor', 'staff')", name="timing_report_role"),
    )
    op.create_index("ix_timing_reports_phone_hash", "timing_reports", ["phone_hash"])
    op.create_index("ix_timing_reports_location_id", "timing_reports", ["location_id"])


def downgrade():
    op.drop_table("timing_reports")
