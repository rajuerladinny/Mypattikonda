"""When an owner answered "do you want enquiries?", and when the shop got its first one."""
from alembic import op
import sqlalchemy as sa

revision = "0114"
down_revision = "0113"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("places", sa.Column("enquiries_asked_on", sa.Date()))
    op.add_column("places", sa.Column("first_enquiry_on", sa.Date()))
    op.execute("UPDATE places SET enquiries_asked_on = (now() AT TIME ZONE 'Asia/Kolkata')::date WHERE enquiries_on")
    op.execute("UPDATE places p SET first_enquiry_on = e.d FROM (SELECT place_id, (min(created_at) AT TIME ZONE 'Asia/Kolkata')::date AS d "
               "FROM enquiries GROUP BY place_id) e WHERE e.place_id = p.id")


def downgrade():
    op.drop_column("places", "first_enquiry_on")
    op.drop_column("places", "enquiries_asked_on")
