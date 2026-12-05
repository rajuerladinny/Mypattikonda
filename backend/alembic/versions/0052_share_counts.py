"""Count shares of the site's WhatsApp cards per town (promo_stats kind "share"); the daily-count key includes the town

Revision ID: 0052
Revises: 0051
Create Date: 2026-12-05
"""
from alembic import op


revision = '0052'
down_revision = '0051'
branch_labels = None
depends_on = None

OLD = "'offer', 'sponsor', 'featured', 'place', 'board', 'job'"


def upgrade() -> None:
    op.drop_constraint('promo_kind', 'promo_stats', type_='check')
    op.create_check_constraint('promo_kind', 'promo_stats', f"kind IN ({OLD}, 'share')")
    # Share cards have the same number in every town, so each town needs its own daily row.
    op.drop_constraint('uq_promo_stat', 'promo_stats', type_='unique')
    op.create_unique_constraint('uq_promo_stat', 'promo_stats', ['location_id', 'kind', 'target_id', 'day'])


def downgrade() -> None:
    op.execute("DELETE FROM promo_stats WHERE kind = 'share'")
    op.drop_constraint('uq_promo_stat', 'promo_stats', type_='unique')
    op.create_unique_constraint('uq_promo_stat', 'promo_stats', ['kind', 'target_id', 'day'])
    op.drop_constraint('promo_kind', 'promo_stats', type_='check')
    op.create_check_constraint('promo_kind', 'promo_stats', f"kind IN ({OLD})")
