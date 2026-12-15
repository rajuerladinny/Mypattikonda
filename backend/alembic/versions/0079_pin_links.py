"""One-time owner pin links for area places

Revision ID: 0079
Revises: 0078
Create Date: 2026-12-15
"""
import sqlalchemy as sa
from alembic import op

revision = "0079"
down_revision = "0078"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "pin_links",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_pin_links_location"), nullable=False),
        sa.Column("key_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("ref_id", sa.String(64), nullable=False),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("admin_users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_on", sa.Date(), nullable=False),
        sa.Column("expires_on", sa.Date(), nullable=False),
        sa.Column("used_on", sa.Date(), nullable=True),
    )
    op.create_index("ix_pin_links_location_id", "pin_links", ["location_id"])
    op.create_index("ix_pin_links_ref_id", "pin_links", ["ref_id"])


def downgrade() -> None:
    op.drop_table("pin_links")
