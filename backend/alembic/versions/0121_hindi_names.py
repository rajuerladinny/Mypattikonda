"""A town's own language can be Hindi (names only; its pages are in English)."""
from alembic import op

revision = "0121"
down_revision = "0120"
branch_labels = None
depends_on = None


def _languages(*langs: str) -> None:
    op.drop_constraint("location_second_lang", "locations", type_="check")
    op.create_check_constraint("location_second_lang", "locations", "second_lang IN (" + ", ".join(f"'{x}'" for x in langs) + ")")


def upgrade():
    _languages("te", "kn", "hi")


def downgrade():
    # A Hindi town goes back to a draft, so its Hindi names are not shown as Telugu.
    op.execute("UPDATE locations SET second_lang = 'te', status = 'draft' WHERE second_lang = 'hi'")
    _languages("te", "kn")
