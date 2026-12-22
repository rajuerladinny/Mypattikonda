"""Local issues: alerts for the sender's phone, and help days neighbours can join."""
from alembic import op
import sqlalchemy as sa

revision = "0096"
down_revision = "0095"
branch_labels = None
depends_on = None


def _location(table):
    return sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name=f"fk_{table}_location"), nullable=False)


def _issue():
    return sa.Column("issue_id", sa.Integer(), sa.ForeignKey("civic_issues.id", ondelete="CASCADE"), nullable=False, unique=True)


def upgrade():
    when = sa.DateTime(timezone=True)
    op.create_table(
        "civic_alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_alerts"),
        _issue(),
        sa.Column("endpoint", sa.Text(), nullable=False),
        sa.Column("p256dh", sa.String(200), nullable=False),
        sa.Column("auth", sa.String(100), nullable=False),
        sa.Column("lang", sa.String(2), nullable=False),
    )
    op.create_table(
        "civic_help_days",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_help_days"),
        _issue(),
        sa.Column("on_date", sa.Date(), nullable=False),
        sa.Column("start", sa.Time(), nullable=False),
        sa.Column("meet", sa.String(160), nullable=False),
        sa.Column("note", sa.String(400)),
        sa.Column("cancelled", sa.Boolean(), nullable=False),
    )
    op.create_table(
        "civic_helpers",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_helpers"),
        sa.Column("day_id", sa.Integer(), sa.ForeignKey("civic_help_days.id", ondelete="CASCADE"), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.UniqueConstraint("day_id", "voter_hash", name="uq_civic_helpers_voter"),
    )
    for table in ("civic_alerts", "civic_help_days", "civic_helpers"):
        op.create_index(f"ix_{table}_location_id", table, ["location_id"])


def downgrade():
    for table in ("civic_helpers", "civic_help_days", "civic_alerts"):
        op.drop_table(table)
