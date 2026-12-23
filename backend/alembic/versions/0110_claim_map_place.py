"""Shop claims for places on the open map list, which have no listing of their own until the claim is approved."""
from alembic import op
import sqlalchemy as sa

revision = "0110"
down_revision = "0109"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("place_claims", sa.Column("ref_id", sa.String(64), nullable=True))
    op.alter_column("place_claims", "place_id", existing_type=sa.Integer(), nullable=True)
    op.create_check_constraint("place_claim_target", "place_claims", "place_id IS NOT NULL OR ref_id IS NOT NULL")


def downgrade():
    op.drop_constraint("place_claim_target", "place_claims", type_="check")
    op.execute("DELETE FROM place_claims WHERE place_id IS NULL")
    op.alter_column("place_claims", "place_id", existing_type=sa.Integer(), nullable=False)
    op.drop_column("place_claims", "ref_id")
