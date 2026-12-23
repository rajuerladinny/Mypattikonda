"""Hide one person's posts: a one-way mark of the phone on questions and answers. Memories, contest photos,
reviews of home-service workers and members' posts can be reported."""
from alembic import op
import sqlalchemy as sa

revision = "0116"
down_revision = "0115"
branch_labels = None
depends_on = None

OLD = ("board", "job", "wish", "news", "question", "answer", "property", "notice")
NEW = ("memory", "contest", "review", "member")


def _kinds(kinds):
    op.drop_constraint("content_report_kind", "content_reports", type_="check")
    op.create_check_constraint("content_report_kind", "content_reports",
                               "target_kind IN (" + ", ".join(f"'{k}'" for k in kinds) + ")")


def upgrade():
    for table in ("questions", "answers"):
        op.add_column(table, sa.Column("sender_hash", sa.String(64)))
    op.add_column("service_bookings", sa.Column("review_hidden", sa.Boolean, nullable=False, server_default=sa.false()))
    _kinds((*OLD, *NEW))


def downgrade():
    op.execute("DELETE FROM content_reports WHERE target_kind IN ('memory', 'contest', 'review', 'member')")
    _kinds(OLD)
    op.drop_column("service_bookings", "review_hidden")
    for table in ("answers", "questions"):
        op.drop_column(table, "sender_hash")
