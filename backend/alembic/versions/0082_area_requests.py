"""Area requests: residents outside the covered areas ask for theirs

Revision ID: 0082
Revises: 0081
Create Date: 2026-12-15
"""
import sqlalchemy as sa
from alembic import op

revision = "0082"
down_revision = "0081"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "area_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_area_requests_location"), nullable=False),
        sa.Column("area_key", sa.String(80), nullable=False),
        sa.Column("area_name", sa.String(80), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.UniqueConstraint("area_key", "voter_hash", name="uq_area_requests_voter"),
    )
    op.create_index("ix_area_requests_location_id", "area_requests", ["location_id"])
    op.create_index("ix_area_requests_area_key", "area_requests", ["area_key"])


def downgrade() -> None:
    op.drop_table("area_requests")
