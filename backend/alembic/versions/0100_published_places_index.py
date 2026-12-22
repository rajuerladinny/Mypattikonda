"""Public pages find the few published places without reading every imported draft."""
from alembic import op
import sqlalchemy as sa

revision = "0100"
down_revision = "0099"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_places_published", "places", ["location_id", "category_id"],
                    postgresql_where=sa.text("status = 'published'"))


def downgrade():
    op.drop_index("ix_places_published", table_name="places")
