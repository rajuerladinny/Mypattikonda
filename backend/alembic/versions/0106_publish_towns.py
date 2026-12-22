"""Open Adoni, Guntakal, Gooty, Kurnool and Anantapur (the owner's decision, 22 December 2026).

Only the live database has these rows when this runs: a new database gets them afterwards, as drafts (locations.py).
An admin can turn any of them back into a draft (Admin, Mana Ooru towns)."""
from alembic import op

revision = "0106"
down_revision = "0105"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("update locations set status = 'published' where status = 'draft' "
               "and slug in ('adoni', 'guntakal', 'gooty', 'kurnool', 'anantapur')")


def downgrade():
    pass  # which of them was a draft before is not known; an admin sets it
