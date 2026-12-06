"""Local news gets a "heritage" topic: town stories from residents (festivals, Jatara, elders' memories),
shown on the Stories page as told by them once an editor has checked them.

Revision ID: 0060
Revises: 0059
Create Date: 2026-12-06
"""
from alembic import op

revision = '0060'
down_revision = '0059'
branch_labels = None
depends_on = None


def _in(values):
    return "category IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.drop_constraint('local_news_category', 'local_news', type_='check')
    op.create_check_constraint('local_news_category', 'local_news', _in(("town", "school", "sports", "health", "farming", "heritage", "other")))


def downgrade() -> None:
    op.execute("UPDATE local_news SET category = 'other' WHERE category = 'heritage'")
    op.drop_constraint('local_news_category', 'local_news', type_='check')
    op.create_check_constraint('local_news_category', 'local_news', _in(("town", "school", "sports", "health", "farming", "other")))
