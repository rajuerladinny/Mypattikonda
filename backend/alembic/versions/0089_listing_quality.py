"""Town-scoped CSV identity and field reviews for directory listings."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0089"
down_revision = "0088"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("places", sa.Column("import_key", sa.String(64), nullable=True))
    op.add_column("places", sa.Column("field_reviews", JSONB(), nullable=False, server_default="{}"))
    op.create_unique_constraint("uq_place_import_key", "places", ["location_id", "import_key"])


def downgrade():
    op.drop_constraint("uq_place_import_key", "places", type_="unique")
    op.drop_column("places", "field_reviews")
    op.drop_column("places", "import_key")
