"""City search by sound: each listed place's name in the loose spelling of app/soundkey.py. Filled at start-up."""
from alembic import op
import sqlalchemy as sa

revision = "0105"
down_revision = "0104"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("area_places", sa.Column("name_key", sa.Text()))


def downgrade():
    op.drop_column("area_places", "name_key")
