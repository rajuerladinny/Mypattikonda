"""Latest comparable grocery prices by shop."""
import sqlalchemy as sa
from alembic import op

revision = "0084"
down_revision = "0083"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "retail_quotes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT",
                  name="fk_retail_quotes_location"), nullable=False),
        sa.Column("area_place_id", sa.Integer(), sa.ForeignKey("area_places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product", sa.String(24), nullable=False),
        sa.Column("paise", sa.Integer(), nullable=False),
        sa.Column("grams", sa.Integer(), nullable=False),
        sa.Column("checked_on", sa.Date(), nullable=False),
        sa.UniqueConstraint("location_id", "area_place_id", "product", name="uq_retail_quote"),
    )
    op.create_index("ix_retail_quotes_location_id", "retail_quotes", ["location_id"])


def downgrade() -> None:
    op.drop_table("retail_quotes")
