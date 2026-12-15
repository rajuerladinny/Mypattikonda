"""Area reference places (data/places/<area>.json) with where each position came from and its accuracy

Revision ID: 0078
Revises: 0077
Create Date: 2026-12-15
"""
import sqlalchemy as sa
from alembic import op

revision = "0078"
down_revision = "0077"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "area_places",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_area_places_location"), nullable=False),
        sa.Column("ref_id", sa.String(64), nullable=False),
        sa.Column("area", sa.String(64), nullable=False),
        sa.Column("list", sa.String(20), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("type", sa.String(40), nullable=False),
        sa.Column("locality", sa.String(200), nullable=False),
        sa.Column("band", sa.Integer(), nullable=False),
        sa.Column("lat", sa.Float(), nullable=True),
        sa.Column("lon", sa.Float(), nullable=True),
        sa.Column("pos_source", sa.String(20), nullable=True),
        sa.Column("pos_accuracy", sa.Integer(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.UniqueConstraint("location_id", "ref_id", name="uq_area_places_ref"),
    )
    op.create_index("ix_area_places_location_id", "area_places", ["location_id"])
    op.create_index("ix_area_places_area", "area_places", ["area"])


def downgrade() -> None:
    op.drop_table("area_places")
