"""Area names a native speaker checked or corrected, over the names that come with the city map data."""
from alembic import op
import sqlalchemy as sa

revision = "0099"
down_revision = "0098"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("area_names",
                    sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("location_id", sa.Integer(), sa.ForeignKey("locations.id", ondelete="RESTRICT", name="fk_area_names_location"), nullable=False),
                    sa.Column("name", sa.String(200), nullable=False),
                    sa.Column("name_local", sa.String(120), nullable=False),
                    sa.Column("checked_by_id", sa.Integer(), sa.ForeignKey("admin_users.id", ondelete="SET NULL"), nullable=True),
                    sa.Column("checked_on", sa.Date(), nullable=False),
                    sa.UniqueConstraint("location_id", "name", name="uq_area_names_name"))
    op.create_index("ix_area_names_location_id", "area_names", ["location_id"])


def downgrade():
    op.drop_table("area_names")
