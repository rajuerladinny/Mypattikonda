"""Residents report an area place as closed or not at that spot

Revision ID: 0083
Revises: 0082
Create Date: 2026-12-19
"""
import sqlalchemy as sa
from alembic import op

revision = "0083"
down_revision = "0082"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("area_places", sa.Column("gone_on", sa.Date(), nullable=True))
    op.add_column("area_places", sa.Column("gone_by", sa.String(10), nullable=True))
    op.create_table(
        "area_place_gone",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_area_place_gone_location"), nullable=False),
        sa.Column("area_place_id", sa.Integer(), sa.ForeignKey("area_places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reason", sa.String(8), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.UniqueConstraint("area_place_id", "voter_hash", name="uq_area_place_gone_voter"),
        sa.CheckConstraint("reason IN ('closed', 'moved')", name="area_place_gone_reason"),
    )
    op.create_index("ix_area_place_gone_location_id", "area_place_gone", ["location_id"])
    op.create_index("ix_area_place_gone_area_place_id", "area_place_gone", ["area_place_id"])


def downgrade() -> None:
    op.drop_table("area_place_gone")
    op.drop_column("area_places", "gone_by")
    op.drop_column("area_places", "gone_on")
