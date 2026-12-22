"""Phone alerts about reservation requests and item prices at pilot shops."""
from alembic import op
import sqlalchemy as sa

revision = "0094"
down_revision = "0093"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "stock_alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_stock_alerts_location"), nullable=False),
        sa.Column("kind", sa.String(11), nullable=False),
        sa.Column("place_id", sa.Integer(), sa.ForeignKey("places.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reservation_id", sa.Integer(), sa.ForeignKey("shop_reservations.id", ondelete="CASCADE")),
        sa.Column("item_id", sa.Integer(), sa.ForeignKey("shop_items.id", ondelete="CASCADE")),
        sa.Column("below_paise", sa.Integer()),
        sa.Column("owner_key_hash", sa.String(64)),
        sa.Column("endpoint", sa.Text(), nullable=False),
        sa.Column("p256dh", sa.String(200), nullable=False),
        sa.Column("auth", sa.String(100), nullable=False),
        sa.Column("lang", sa.String(2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('shop', 'reservation', 'price')", name="stock_alert_kind"),
    )
    for column in ("location_id", "place_id", "reservation_id", "item_id"):
        op.create_index(f"ix_stock_alerts_{column}", "stock_alerts", [column])


def downgrade():
    op.drop_table("stock_alerts")
