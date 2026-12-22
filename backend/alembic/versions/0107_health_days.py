"""One line of numbers a day about the site itself: requests, errors, speed, storage (app/health_history.py)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0107"
down_revision = "0106"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "health_days",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("requests", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("errors", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("speeds", postgresql.ARRAY(sa.Integer()), nullable=False),
        sa.Column("job_failures", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("connections_peak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("db_bytes", sa.BigInteger()),
        sa.Column("backup_bytes", sa.BigInteger()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade():
    op.drop_table("health_days")
