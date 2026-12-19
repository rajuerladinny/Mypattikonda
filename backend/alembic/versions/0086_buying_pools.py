"""Association-scoped grocery interest and volume quotes."""
import sqlalchemy as sa
from alembic import op

revision = "0086"
down_revision = "0085"
branch_labels = depends_on = None


def upgrade():
    for table, key, target, constraint, values in [
        ("pool_interests", "member_id", "society_members.id", "uq_pool_interest", ["kg"]),
        ("pool_quotes", "society_id", "societies.id", "uq_pool_quote", ["minimum_kg", "paise_per_kg"]),
    ]:
        op.create_table(
            table,
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT",
                      name=f"fk_{table}_location"), nullable=False),
            sa.Column(key, sa.Integer(), sa.ForeignKey(target, ondelete="CASCADE"), nullable=False),
            sa.Column("week", sa.Date(), nullable=False),
            sa.Column("product", sa.String(24), nullable=False),
            *(sa.Column(field, sa.Integer(), nullable=False) for field in values),
            sa.UniqueConstraint("location_id", key, "week", "product", name=constraint),
        )
        op.create_index(f"ix_{table}_location_id", table, ["location_id"])


def downgrade():
    op.drop_table("pool_quotes")
    op.drop_table("pool_interests")
