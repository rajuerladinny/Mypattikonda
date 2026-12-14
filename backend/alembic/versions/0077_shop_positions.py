"""Positions of Kodigehalli local-list places, from residents and editors standing at them

Revision ID: 0077
Revises: 0076
Create Date: 2026-12-14
"""
import sqlalchemy as sa
from alembic import op

revision = "0077"
down_revision = "0076"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shop_position_tips",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_shop_position_tips_location"), nullable=False),
        sa.Column("ref_id", sa.String(64), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lon", sa.Float(), nullable=False),
        sa.Column("accuracy", sa.Integer(), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("used_on", sa.Date(), nullable=True),
        sa.UniqueConstraint("location_id", "ref_id", "voter_hash", name="uq_shop_position_tips_voter"),
    )
    op.create_index("ix_shop_position_tips_location_id", "shop_position_tips", ["location_id"])
    op.create_index("ix_shop_position_tips_ref_id", "shop_position_tips", ["ref_id"])
    op.create_table(
        "shop_positions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_shop_positions_location"), nullable=False),
        sa.Column("ref_id", sa.String(64), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lon", sa.Float(), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("saved_on", sa.Date(), nullable=False),
        sa.Column("saved_by", sa.Integer(), sa.ForeignKey("admin_users.id", ondelete="SET NULL"), nullable=True),
        sa.UniqueConstraint("location_id", "ref_id", name="uq_shop_positions_ref"),
    )
    op.create_index("ix_shop_positions_location_id", "shop_positions", ["location_id"])


def downgrade() -> None:
    op.drop_table("shop_positions")
    op.drop_table("shop_position_tips")
