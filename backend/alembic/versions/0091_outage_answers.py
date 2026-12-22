"""Neighbours say whether an outage affects them too, or is over."""
from alembic import op
import sqlalchemy as sa

revision = "0091"
down_revision = "0090"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "outage_answers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_outage_answers_location"), nullable=False),
        sa.Column("notice_id", sa.Integer(), sa.ForeignKey("notices.id", ondelete="CASCADE"), nullable=False),
        sa.Column("answer", sa.String(4), nullable=False),
        sa.Column("voter_hash", sa.String(64), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("notice_id", "voter_hash", name="uq_outage_answers_voter"),
        sa.CheckConstraint("answer IN ('out', 'back')", name="outage_answer"),
    )
    op.create_index("ix_outage_answers_location_id", "outage_answers", ["location_id"])
    op.create_index("ix_outage_answers_notice_id", "outage_answers", ["notice_id"])


def downgrade():
    op.drop_table("outage_answers")
