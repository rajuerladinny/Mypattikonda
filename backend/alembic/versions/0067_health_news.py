"""News section for health alerts: Google News feeds on the Nipah virus in English and Telugu. While they
carry news from the last few days, the site shows a Nipah alert with precautions.

Revision ID: 0067
Revises: 0066
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = '0067'
down_revision = '0066'
branch_labels = None
depends_on = None

AP = "Andhra Pradesh"
FEEDS = [
    ("health", "Google News · Nipah virus (English)", "https://news.google.com/rss/search?q=Nipah+virus+India&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("health", "Google News · నిపా వైరస్ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%A8%E0%B0%BF%E0%B0%AA%E0%B0%BE+%E0%B0%B5%E0%B1%88%E0%B0%B0%E0%B0%B8%E0%B1%8D&hl=te&gl=IN&ceid=IN:te", "te", AP),
]


def upgrade() -> None:
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala', 'tech', 'jobs', 'agri', 'health')")
    feeds = sa.table('news_feeds', sa.column('section'), sa.column('name'), sa.column('url'), sa.column('language'),
                     sa.column('enabled', sa.Boolean), sa.column('state'))
    conn = op.get_bind()
    for section, name, url, lang, state in FEEDS:
        if conn.execute(sa.text("SELECT 1 FROM news_feeds WHERE url = :u"), {"u": url}).first() is None:
            conn.execute(feeds.insert().values(section=section, name=name, url=url, language=lang, enabled=True, state=state))


def downgrade() -> None:
    op.execute("DELETE FROM news_items WHERE section = 'health'")
    op.execute("DELETE FROM news_feeds WHERE section = 'health'")
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala', 'tech', 'jobs', 'agri')")
