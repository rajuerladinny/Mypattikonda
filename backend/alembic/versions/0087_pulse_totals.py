"""Public weekly request totals for the Kodigehalli pulse."""
from alembic import op
import sqlalchemy as sa

revision = "0087"
down_revision = "0086"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "pulse_totals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT",
                  name="fk_pulse_totals_location"), nullable=False),
        sa.Column("week", sa.Date(), nullable=False),
        sa.Column("radius", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("requests", sa.Integer(), nullable=False),
        sa.UniqueConstraint("location_id", "week", "radius", "category", name="uq_pulse_total"),
        sa.CheckConstraint("requests >= 3", name="pulse_public_minimum"),
    )
    op.create_index("ix_pulse_totals_location_id", "pulse_totals", ["location_id"])


def downgrade():
    op.drop_table("pulse_totals")
