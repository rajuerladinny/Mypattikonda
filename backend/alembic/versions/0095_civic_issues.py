"""Local issues reported by residents: their history and neighbours' answers."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0095"
down_revision = "0094"
branch_labels = None
depends_on = None


def _location(table):
    return sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name=f"fk_{table}_location"), nullable=False)


def _issue():
    return sa.Column("issue_id", sa.Integer(), sa.ForeignKey("civic_issues.id", ondelete="CASCADE"), nullable=False)


def upgrade():
    when = sa.DateTime(timezone=True)
    op.create_table(
        "civic_issues",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_issues"),
        sa.Column("reference", sa.String(20), nullable=False, unique=True),
        sa.Column("manage_hash", sa.String(64), nullable=False),
        sa.Column("reporter_hash", sa.String(64), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("place", sa.String(160), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("lang", sa.String(2), nullable=False),
        sa.Column("town_id", sa.Integer(), sa.ForeignKey("towns.id", ondelete="SET NULL")),
        sa.Column("latitude", sa.Float()),
        sa.Column("longitude", sa.Float()),
        sa.Column("photo_key", sa.String(300)),
        sa.Column("photo_variants", JSONB()),
        sa.Column("photo_width", sa.Integer()),
        sa.Column("photo_height", sa.Integer()),
        sa.Column("contact_sealed", sa.Text()),
        sa.Column("complaint_sealed", sa.Text()),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("editor_note", sa.String(300)),
        sa.Column("rev", sa.Integer(), nullable=False),
        sa.Column("published_at", when),
        sa.Column("active_at", when, nullable=False),
        sa.Column("closed_at", when),
        sa.Column("created_at", when, server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", when, server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("kind IN ('streetlight', 'garbage', 'road', 'drain', 'water', 'footpath', 'tree', 'other')", name="civic_issue_kind"),
        sa.CheckConstraint("status IN ('review', 'published', 'fixed', 'returned')", name="civic_issue_status"),
    )
    op.create_table(
        "civic_updates",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_updates"),
        _issue(),
        sa.Column("by", sa.String(10), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("office", sa.String(20)),
        sa.Column("body", sa.String(600)),
        sa.Column("source", sa.String(200)),
        sa.Column("source_url", sa.String(400)),
        sa.Column("at", when, nullable=False),
        sa.CheckConstraint("by IN ('resident', 'editor', 'office')", name="civic_update_by"),
        sa.CheckConstraint("kind IN ('published', 'corrected', 'complaint', 'note', 'fixed', 'reopened')", name="civic_update_kind"),
        sa.CheckConstraint("by <> 'office' OR source IS NOT NULL", name="civic_update_source"),
    )
    op.create_table(
        "civic_answers",
        sa.Column("id", sa.Integer(), primary_key=True),
        _location("civic_answers"),
        _issue(),
        sa.Column("answer", sa.String(5), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=False),
        sa.Column("at", when, nullable=False),
        sa.UniqueConstraint("issue_id", "voter_hash", name="uq_civic_answers_voter"),
        sa.CheckConstraint("answer IN ('same', 'fixed')", name="civic_answer"),
    )
    for table, columns in {"civic_issues": ("location_id", "town_id", "status"), "civic_updates": ("location_id", "issue_id"),
                           "civic_answers": ("location_id", "issue_id")}.items():
        for column in columns:
            op.create_index(f"ix_{table}_{column}", table, [column])


def downgrade():
    for table in ("civic_answers", "civic_updates", "civic_issues"):
        op.drop_table(table)
