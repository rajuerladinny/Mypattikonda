"""Shop owners: ask for a plan (or to stop one), and answer what they would pay. No money is taken by either."""
from alembic import op
import sqlalchemy as sa

revision = "0098"
down_revision = "0097"
branch_labels = None
depends_on = None


def _common(table):
    return (sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name=f"fk_{table}_location"), nullable=False),
            sa.Column("place_id", sa.Integer(), sa.ForeignKey("places.id", ondelete="CASCADE"), nullable=False, unique=True))


def upgrade():
    op.create_table("shop_plan_asks", *_common("shop_plan_asks"),
                    sa.Column("want", sa.String(10), nullable=False),
                    sa.Column("months", sa.Integer(), nullable=False),
                    sa.Column("asked_at", sa.DateTime(timezone=True), nullable=False),
                    sa.CheckConstraint("want IN ('plus', 'premium', 'stop')", name="shop_plan_ask_want"),
                    sa.CheckConstraint("months BETWEEN 1 AND 12", name="shop_plan_ask_months"))
    op.create_table("shop_price_answers", *_common("shop_price_answers"),
                    sa.Column("rupees", sa.Integer(), nullable=False),
                    sa.Column("answered_on", sa.Date(), nullable=False),
                    sa.CheckConstraint("rupees IN (0, 199, 499, 999)", name="shop_price_answer_rupees"))
    for table in ("shop_plan_asks", "shop_price_answers"):
        op.create_index(f"ix_{table}_location_id", table, ["location_id"])


def downgrade():
    op.drop_table("shop_price_answers")
    op.drop_table("shop_plan_asks")
