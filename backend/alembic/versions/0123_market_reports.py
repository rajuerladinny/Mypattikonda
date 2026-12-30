"""Latest import status per district and the components of newly imported quotes."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0123"
down_revision = "0122"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("price_alerts", sa.Column("once_available", sa.Boolean, server_default=sa.false(), nullable=False))
    op.add_column("market_prices", sa.Column("observations", JSONB, nullable=True))
    op.create_table("market_imports", sa.Column("area", sa.String(100), primary_key=True),
                    sa.Column("requested", sa.DateTime(timezone=True), nullable=False),
                    sa.Column("succeeded", sa.DateTime(timezone=True)),
                    sa.Column("report", JSONB, nullable=False))


def downgrade():
    op.drop_column("price_alerts", "once_available")
    op.drop_table("market_imports")
    op.drop_column("market_prices", "observations")
