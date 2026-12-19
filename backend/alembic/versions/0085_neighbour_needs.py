"""Opt-in weekly Kodigehalli needs poll."""
from alembic import op
import sqlalchemy as sa

revision = "0085"
down_revision = "0084"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "neighbour_needs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT",
                  name="fk_neighbour_needs_location"), nullable=False),
        sa.Column("week", sa.Date(), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("radius", sa.Integer(), nullable=False),
        sa.UniqueConstraint("location_id", "week", "token_hash", name="uq_neighbour_need"),
    )
    op.create_index("ix_neighbour_needs_location_id", "neighbour_needs", ["location_id"])


def downgrade():
    op.drop_table("neighbour_needs")
