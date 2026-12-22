"""Pilot shops: items with pack size, price and stock, and reservation requests."""
from alembic import op
import sqlalchemy as sa

revision = "0093"
down_revision = "0092"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("places", sa.Column("stock_pilot", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.create_table(
        "shop_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_shop_items_location"), nullable=False),
        sa.Column("place_id", sa.Integer(), sa.ForeignKey("places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column("unit", sa.String(2), nullable=False),
        sa.Column("paise", sa.Integer(), nullable=False),
        sa.Column("offer_paise", sa.Integer()),
        sa.Column("offer_until", sa.Date()),
        sa.Column("stock", sa.String(3), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("unit IN ('g', 'kg', 'ml', 'l', 'pc')", name="shop_item_unit"),
        sa.CheckConstraint("stock IN ('in', 'low', 'out')", name="shop_item_stock"),
        sa.CheckConstraint("qty > 0 AND paise > 0", name="shop_item_positive"),
        sa.CheckConstraint("offer_paise IS NULL OR (offer_paise > 0 AND offer_paise < paise)", name="shop_item_offer"),
    )
    op.create_table(
        "shop_reservations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_shop_reservations_location"), nullable=False),
        sa.Column("place_id", sa.Integer(), sa.ForeignKey("places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("item_id", sa.Integer(), sa.ForeignKey("shop_items.id", ondelete="SET NULL")),
        sa.Column("item", sa.String(120), nullable=False),
        sa.Column("paise", sa.Integer(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("phone_sealed", sa.Text(), nullable=False),
        sa.Column("phone_hash", sa.String(64), nullable=False),
        sa.Column("reference", sa.String(20), nullable=False, unique=True),
        sa.Column("resident_hash", sa.String(64), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("shop_note", sa.String(200)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hold_until", sa.DateTime(timezone=True)),
        sa.CheckConstraint("status IN ('requested', 'accepted', 'declined', 'cancelled', 'collected')", name="shop_reservation_status"),
        sa.CheckConstraint("count BETWEEN 1 AND 10", name="shop_reservation_count"),
    )
    for table in ("shop_items", "shop_reservations"):
        op.create_index(f"ix_{table}_location_id", table, ["location_id"])
        op.create_index(f"ix_{table}_place_id", table, ["place_id"])
    op.create_index("ix_shop_reservations_phone_hash", "shop_reservations", ["phone_hash"])


def downgrade():
    op.drop_table("shop_reservations")
    op.drop_table("shop_items")
    op.drop_column("places", "stock_pilot")
