"""history stories section

Revision ID: 0013
Revises: 0012
"""
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("history_section", "history_entries", type_="check")
    op.create_check_constraint("history_section", "history_entries", "section IN ('name', 'timeline', 'story')")


def downgrade() -> None:
    op.execute("DELETE FROM history_entries WHERE section = 'story'")
    op.drop_constraint("history_section", "history_entries", type_="check")
    op.create_check_constraint("history_section", "history_entries", "section IN ('name', 'timeline')")
