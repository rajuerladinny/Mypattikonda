"""Invite links residents choose to make: a code, a hash of the maker's key and a count."""
from alembic import op
import sqlalchemy as sa

revision = "0101"
down_revision = "0100"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("invites",
                    sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_invites_location"), nullable=False),
                    sa.Column("code", sa.String(12), nullable=False),
                    sa.Column("key_hash", sa.String(64), nullable=False),
                    sa.Column("used", sa.Integer(), nullable=False),
                    sa.Column("created_on", sa.Date(), nullable=False),
                    sa.Column("last_on", sa.Date(), nullable=False),
                    sa.UniqueConstraint("code", name="uq_invites_code"))
    op.create_index("ix_invites_location_id", "invites", ["location_id"])


def downgrade():
    op.drop_table("invites")
