"""Area places found only by name ("check") and residents' answers on them

Revision ID: 0081
Revises: 0080
Create Date: 2026-12-15
"""
import sqlalchemy as sa
from alembic import op

revision = "0081"
down_revision = "0080"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("area_places", sa.Column("check", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("area_places", sa.Column("decided", sa.String(10), nullable=True))
    op.add_column("area_places", sa.Column("decided_on", sa.Date(), nullable=True))
    op.create_table(
        "area_place_checks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_area_place_checks_location"), nullable=False),
        sa.Column("area_place_id", sa.Integer(), sa.ForeignKey("area_places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("answer", sa.String(3), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.UniqueConstraint("area_place_id", "voter_hash", name="uq_area_place_checks_voter"),
        sa.CheckConstraint("answer IN ('yes', 'no')", name="area_place_check_answer"),
    )
    op.create_index("ix_area_place_checks_location_id", "area_place_checks", ["location_id"])
    op.create_index("ix_area_place_checks_area_place_id", "area_place_checks", ["area_place_id"])


def downgrade() -> None:
    op.drop_table("area_place_checks")
    op.drop_column("area_places", "decided_on")
    op.drop_column("area_places", "decided")
    op.drop_column("area_places", "check")
