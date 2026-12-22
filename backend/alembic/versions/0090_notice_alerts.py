"""One phone alert per notice, and residents can report a notice."""
from alembic import op
import sqlalchemy as sa

revision = "0090"
down_revision = "0089"
branch_labels = None
depends_on = None

OLD = "'board', 'job', 'wish', 'news', 'question', 'answer', 'property'"


def _kinds(allowed: str):
    op.drop_constraint("content_report_kind", "content_reports", type_="check")
    op.create_check_constraint("content_report_kind", "content_reports", f"target_kind IN ({allowed})")


def upgrade():
    op.add_column("notices", sa.Column("alerted_at", sa.DateTime(timezone=True), nullable=True))
    # Notices already on the site were alerted when they were published; publishing them again must stay silent.
    op.execute("UPDATE notices SET alerted_at = updated_at WHERE status <> 'draft'")
    _kinds(OLD + ", 'notice'")


def downgrade():
    op.execute("DELETE FROM content_reports WHERE target_kind = 'notice'")
    _kinds(OLD)
    op.drop_column("notices", "alerted_at")
